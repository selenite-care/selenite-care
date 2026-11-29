import { auth } from "@/auth";
import { parseAppointmentSchedule } from "@/lib/appointmentSchedule";
import { db } from "@/lib/db";
import { deleteBookingWithPrescriptionFiles } from "@/lib/bookingDeletion";
import {
  EPSInitializationError,
  EPS_INITIATION_ERROR_MESSAGE,
  generateTransactionId,
  initializeEPSPayment,
} from "@/lib/eps";
import {
  getSetting,
  isOneTimeConsultationEnabled,
  ONE_TIME_CONSULTATION_PRICE,
} from "@/lib/settings";
import { getSlotBlockingBookingWhere } from "@/lib/oneTimeConsultation";
import { deletePrescriptionFiles } from "@/lib/prescriptionStorage";
import { formatTimeSlot, generateTimeSlots } from "@/lib/slotGenerator";

export const runtime = "nodejs";

type InitiateConsultationPayload = {
  doctorId?: unknown;
  preferredDate?: unknown;
  timeSlot?: unknown;
};

class SlotUnavailableError extends Error {}

function parsePrice(value: string | null) {
  const price = parseFloat(value ?? "");

  return Number.isFinite(price) && price > 0 ? price : null;
}

function normalizeCustomerPhone(phone: string | null) {
  const normalizedPhone = phone?.replace(/\D/g, "").slice(-11);
  return normalizedPhone || "01000000000";
}

function getAppBaseUrl(request: Request) {
  return (
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ??
    new URL(request.url).origin
  );
}

export async function POST(request: Request) {
  const session = await auth();

  if (!session?.user?.id) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }

  let bookingId: string | null = null;

  try {
    if (!(await isOneTimeConsultationEnabled())) {
      return Response.json(
        { error: "Online Video Consultation is currently unavailable" },
        { status: 403 },
      );
    }

    const body = (await request.json().catch(() => null)) as
      | InitiateConsultationPayload
      | null;
    const doctorId =
      typeof body?.doctorId === "string" ? body.doctorId.trim() : "";
    const schedule = parseAppointmentSchedule(
      body?.preferredDate,
      body?.timeSlot,
    );

    if (!doctorId || !schedule) {
      return Response.json(
        {
          error:
            "A valid doctor, preferred date, and time slot are required.",
        },
        { status: 400 },
      );
    }

    const [doctor, user, packagePrice] = await Promise.all([
      db.doctor.findFirst({
        where: {
          id: doctorId,
          isActive: true,
        },
        select: {
          id: true,
          availability: true,
          slotDuration: true,
          slotBuffer: true,
        },
      }),
      db.user.findUnique({
        where: {
          id: session.user.id,
        },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
        },
      }),
      getSetting(ONE_TIME_CONSULTATION_PRICE).then(parsePrice),
    ]);

    if (!doctor) {
      return Response.json(
        { error: "Doctor not found or is not currently active." },
        { status: 404 },
      );
    }

    if (!user) {
      return Response.json({ error: "User not found." }, { status: 404 });
    }

    if (packagePrice === null) {
      return Response.json(
        { error: "One-time consultation price is not configured correctly." },
        { status: 500 },
      );
    }

    const merchantTransactionId = generateTransactionId();
    const bookingResult = await db.$transaction(async (tx) => {
      const abandonedReports = await tx.prescription.findMany({
        where: {
          booking: {
            is: {
              userId: user.id,
              status: "PENDING",
              isOneTimeConsultation: true,
              oneTimeConsultation: {
                is: { paymentStatus: "UNPAID" },
              },
            },
          },
        },
        select: { pdfPath: true },
      });

      await tx.booking.deleteMany({
        where: {
          userId: user.id,
          status: "PENDING",
          isOneTimeConsultation: true,
          oneTimeConsultation: {
            is: {
              paymentStatus: "UNPAID",
            },
          },
        },
      });

      const activeBooking = await tx.booking.findFirst({
        where: {
          userId: user.id,
          status: {
            in: ["PENDING", "CONFIRMED"],
          },
        },
        select: {
          id: true,
        },
      });

      if (activeBooking) {
        throw new Error("ACTIVE_BOOKING_EXISTS");
      }

      const existingSlotBooking = await tx.booking.findFirst({
        where: {
          ...getSlotBlockingBookingWhere(),
          doctorId: doctor.id,
          timeSlot: schedule.timeSlot,
          appointmentTime: {
            gte: schedule.startOfDay,
            lt: schedule.endOfDay,
          },
          status: {
            notIn: ["CANCELLED"],
          },
        },
        select: {
          id: true,
        },
      });

      if (existingSlotBooking) {
        throw new SlotUnavailableError();
      }

      const existingSlotBookings = await tx.booking.findMany({
        where: {
          ...getSlotBlockingBookingWhere(),
          doctorId: doctor.id,
          timeSlot: {
            not: null,
          },
          appointmentTime: {
            gte: schedule.startOfDay,
            lt: schedule.endOfDay,
          },
          status: {
            notIn: ["CANCELLED"],
          },
        },
        select: {
          timeSlot: true,
          slotDuration: true,
        },
      });
      const requestedSlot = generateTimeSlots(
        doctor.availability,
        schedule.requestedDate,
        existingSlotBookings,
        doctor.slotDuration,
        doctor.slotBuffer,
      ).find((slot) => slot.time === schedule.timeSlot);

      if (!requestedSlot?.available) {
        throw new SlotUnavailableError();
      }

      const existingBookings = await tx.booking.findMany({
        select: {
          doctorId: true,
          token: true,
        },
      });
      const usedTokens = new Set(
        existingBookings.map((existingBooking) => existingBooking.token),
      );
      const highestDoctorSerial = existingBookings.reduce(
        (highest, existingBooking) => {
          if (existingBooking.doctorId !== doctor.id) return highest;

          const serial = Number.parseInt(existingBooking.token, 10);
          return Number.isNaN(serial) ? highest : Math.max(highest, serial);
        },
        0,
      );
      let nextSerial = highestDoctorSerial + 1;
      let token = String(nextSerial).padStart(4, "0");

      while (usedTokens.has(token)) {
        nextSerial += 1;
        token = String(nextSerial).padStart(4, "0");
      }

      const booking = await tx.booking.create({
        data: {
          userId: user.id,
          doctorId: doctor.id,
          status: "PENDING",
          isOneTimeConsultation: true,
          appointmentTime: schedule.appointmentTime,
          timeSlot: schedule.timeSlot,
          slotDuration: doctor.slotDuration,
          token,
          oneTimeConsultation: {
            create: {
              packagePrice,
              epsMerchantTxnId: merchantTransactionId,
              includesFollowUp: false,
            },
          },
        },
        select: {
          id: true,
        },
      });

      return {
        booking,
        abandonedReportPaths: abandonedReports.map((report) => report.pdfPath),
      };
    }, { isolationLevel: "Serializable" });
    const booking = bookingResult.booking;
    bookingId = booking.id;

    try {
      await deletePrescriptionFiles(bookingResult.abandonedReportPaths);
    } catch (cleanupError) {
      console.error(
        "Abandoned consultation report files could not be removed:",
        cleanupError,
      );
    }

    const appBaseUrl = getAppBaseUrl(request);
    const successUrl = `${appBaseUrl}/api/one-time-consultation/success`;
    const failUrl = `${appBaseUrl}/api/one-time-consultation/fail`;
    const cancelUrl = `${appBaseUrl}/api/one-time-consultation/cancel`;
    console.log("EPS callback URLs:", {
      successUrl,
      failUrl,
      cancelUrl,
      NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    });
    const payment = await initializeEPSPayment({
      merchantTransactionId,
      customerOrderId: `CONSULTATION-${booking.id}`,
      totalAmount: packagePrice,
      successUrl,
      failUrl,
      cancelUrl,
      customerName: user.name || "Selenite Care Client",
      customerEmail: user.email || "",
      customerPhone: normalizeCustomerPhone(user.phone),
      productName: `Online Video Consultation - ${formatTimeSlot(schedule.timeSlot)} - Selenite Care`,
      valueA: booking.id,
      valueB: user.id,
    });

    return Response.json({
      redirectUrl: payment.redirectUrl,
      amount: packagePrice,
    });
  } catch (error) {
    if (
      error instanceof SlotUnavailableError ||
      (typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "P2034")
    ) {
      return Response.json(
        {
          error:
            "This time slot is no longer available. Please select another slot.",
        },
        { status: 409 },
      );
    }

    if (error instanceof Error && error.message === "ACTIVE_BOOKING_EXISTS") {
      return Response.json(
        {
          error:
            "You already have a pending or confirmed booking. Complete or cancel it before starting another consultation.",
        },
        { status: 409 },
      );
    }

    if (bookingId) {
      await deleteBookingWithPrescriptionFiles(bookingId).catch((cleanupError) => {
        console.error(
          "Failed to clean up one-time consultation booking:",
          cleanupError,
        );
      });
    }

    console.error("One-time consultation EPS initiation failed:", error);
    return Response.json(
      {
        error:
          error instanceof EPSInitializationError
            ? EPS_INITIATION_ERROR_MESSAGE
            : "Unable to initiate one-time consultation payment.",
      },
      { status: 500 },
    );
  }
}
