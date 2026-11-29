"use client";

import "react-phone-number-input/style.css";

import { ArrowLeft, Check, Loader2 } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import PhoneInput, { isValidPhoneNumber } from "react-phone-number-input";
import DoctorAvailabilityDatePicker from "@/components/consultations/DoctorAvailabilityDatePicker";
import TimeSlotSelector from "@/components/consultations/TimeSlotSelector";
import { trackBeginCheckout } from "@/lib/analytics";
import { formatFullDate } from "@/lib/dateUtils";
import { EPS_INITIATION_ERROR_MESSAGE } from "@/lib/paymentMessages";

type ConsultationDoctor = {
  id: string;
  name: string;
  designation: string;
  availability: string;
  specialization: "AESTHETICIAN" | "NUTRITIONIST" | "PSYCHIATRIST";
};

type DoctorsResponse = {
  doctors?: ConsultationDoctor[];
  error?: string;
};

type BookingResponse = {
  redirectUrl?: string;
  amount?: number;
  error?: string;
};

const BENEFITS = [
  "Online video doctor consultation",
  "Root cause identification and guidance",
  "Personalized product recommendations",
];
type OneTimeConsultationFormProps = {
  enabled: boolean;
  showPackageSummary?: boolean;
  price: number;
  isPricingLoading?: boolean;
  initialError?: string;
};

export default function OneTimeConsultationForm({
  enabled,
  ...props
}: OneTimeConsultationFormProps) {
  return enabled ? <ConsultationForm {...props} /> : null;
}

function ConsultationForm({
  showPackageSummary = true,
  price,
  isPricingLoading = false,
  initialError = "",
}: Omit<OneTimeConsultationFormProps, "enabled">) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState<string | undefined>();
  const [email, setEmail] = useState("");
  const [doctorId, setDoctorId] = useState("");
  const [preferredDate, setPreferredDate] = useState("");
  const [timeSlot, setTimeSlot] = useState("");
  const [scheduleStep, setScheduleStep] = useState<"date" | "time">("date");
  const [doctors, setDoctors] = useState<ConsultationDoctor[]>([]);
  const [isLoadingDoctors, setIsLoadingDoctors] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(initialError);
  const selectedDoctor = doctors.find((doctor) => doctor.id === doctorId);

  useEffect(() => {
    let isMounted = true;

    async function loadDoctors() {
      try {
        const response = await fetch("/api/appointment/doctors", {
          cache: "no-store",
        });
        const data = (await response.json().catch(() => null)) as
          | DoctorsResponse
          | null;

        if (!response.ok) {
          throw new Error(data?.error ?? "Unable to load doctors.");
        }

        if (isMounted) {
          const loadedDoctors = data?.doctors ?? [];
          setDoctors(loadedDoctors);
          setDoctorId((currentDoctorId) =>
            currentDoctorId || loadedDoctors[0]?.id || "",
          );
        }
      } catch (loadError) {
        if (isMounted) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load doctors.",
          );
        }
      } finally {
        if (isMounted) setIsLoadingDoctors(false);
      }
    }

    void loadDoctors();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    function resetSubmitting() {
      setIsSubmitting(false);
    }

    function handleVisibilityChange() {
      if (document.visibilityState === "visible") resetSubmitting();
    }

    window.addEventListener("pageshow", resetSubmitting);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.removeEventListener("pageshow", resetSubmitting);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (
      !name.trim() ||
      !email.trim() ||
      !doctorId ||
      !preferredDate ||
      !timeSlot
    ) {
      setError("Please complete all required fields.");
      return;
    }

    if (!phone || !isValidPhoneNumber(phone)) {
      setError("Please enter a valid phone number.");
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch("/api/one-time-consultation/landing", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: name.trim(),
          phone,
          email: email.trim(),
          doctorId,
          preferredDate,
          timeSlot,
        }),
      });
      const data = (await response.json().catch(() => null)) as
        | BookingResponse
        | null;

      if (!response.ok || !data?.redirectUrl) {
        throw new Error(data?.error ?? EPS_INITIATION_ERROR_MESSAGE);
      }

      if (typeof data.amount !== "number" || data.amount <= 0) {
        throw new Error("Unable to confirm the consultation price.");
      }

      trackBeginCheckout(
        [
          {
            id: "ONE_TIME_CONSULTATION",
            name: "Online Video Consultation \u2014 Selenite Care",
            price: data.amount,
            category: "Consultation",
            quantity: 1,
          },
        ],
        data.amount,
      );

      window.location.href = data.redirectUrl;
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : EPS_INITIATION_ERROR_MESSAGE,
      );
      setIsSubmitting(false);
    }
  }

  return (
    <section className="h-full w-full max-w-xl overflow-hidden rounded-lg border border-[#D4B47A] bg-white shadow-sm dark:bg-[#1F1B18]">
      {showPackageSummary ? (
        <header className="bg-gradient-to-br from-[#E4C98D] via-[#D4B47A] to-[#B89047] px-5 py-5 text-[#2B2B2B] sm:px-6">
          <p className="text-xs font-semibold uppercase">One-Time Package</p>
          <h2
            className="mt-2 text-2xl font-semibold"
            style={{ fontFamily: "Playfair Display, serif" }}
          >
            Online Video Consultation {"\u2014"}{" "}
            {price > 0
              ? `${price.toLocaleString("en-US")} BDT`
              : "Price unavailable"}
          </h2>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {BENEFITS.map((benefit) => (
              <li
                key={benefit}
                className="flex items-start gap-2 text-xs leading-5"
              >
                <Check
                  className="mt-0.5 h-3.5 w-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span>{benefit}</span>
              </li>
            ))}
          </ul>
        </header>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-4 p-5 sm:p-6">
        {!showPackageSummary ? (
          <div>
            <p className="text-xs font-semibold uppercase text-[#B89047]">
              Reserve Your Slot
            </p>
            <h3
              className="mt-1 text-2xl font-semibold text-[#2B2B2B] dark:text-[#F0EDE8]"
              style={{ fontFamily: "Playfair Display, serif" }}
            >
              Book Your Consultation
            </h3>
          </div>
        ) : null}
        <div>
          <label
            htmlFor="consultation-name"
            className="text-sm font-medium text-[#2B2B2B] dark:text-[#F0EDE8]"
          >
            Full Name
          </label>
          <input
            id="consultation-name"
            type="text"
            autoComplete="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            className="mt-2 h-11 w-full rounded-md border border-[#EADDCD] bg-white px-3 text-sm text-[#2B2B2B] outline-none transition-colors placeholder:text-[#A69789] focus:border-[#B87B68] focus:ring-1 focus:ring-[#B87B68] dark:border-[#3D3530] dark:bg-[#141210] dark:text-[#F0EDE8] dark:placeholder:text-[#8A7D75]"
            placeholder="Your full name"
          />
        </div>

        <div>
          <label
            htmlFor="consultation-phone"
            className="text-sm font-medium text-[#2B2B2B] dark:text-[#F0EDE8]"
          >
            Phone Number
          </label>
          <div className="one-time-consultation-phone mt-2">
            <PhoneInput
              id="consultation-phone"
              defaultCountry="BD"
              international
              countryCallingCodeEditable={false}
              value={phone}
              onChange={setPhone}
              placeholder="Your phone number"
              required
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="consultation-email"
            className="text-sm font-medium text-[#2B2B2B] dark:text-[#F0EDE8]"
          >
            Email Address
          </label>
          <input
            id="consultation-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            className="mt-2 h-11 w-full rounded-md border border-[#EADDCD] bg-white px-3 text-sm text-[#2B2B2B] outline-none transition-colors placeholder:text-[#A69789] focus:border-[#B87B68] focus:ring-1 focus:ring-[#B87B68] dark:border-[#3D3530] dark:bg-[#141210] dark:text-[#F0EDE8] dark:placeholder:text-[#8A7D75]"
            placeholder="you@example.com"
          />
        </div>

        <div>
          <label
            htmlFor="consultation-doctor"
            className="text-sm font-medium text-[#2B2B2B] dark:text-[#F0EDE8]"
          >
            Select Doctor
          </label>
          <select
            id="consultation-doctor"
            value={doctorId}
            onChange={(event) => {
              setDoctorId(event.target.value);
              setPreferredDate("");
              setTimeSlot("");
              setScheduleStep("date");
              setError("");
            }}
            required
            disabled={isLoadingDoctors || doctors.length === 0}
            className="mt-2 h-11 w-full rounded-md border border-[#EADDCD] bg-white px-3 text-sm text-[#2B2B2B] outline-none transition-colors focus:border-[#B87B68] focus:ring-1 focus:ring-[#B87B68] disabled:cursor-not-allowed disabled:opacity-60 dark:border-[#3D3530] dark:bg-[#141210] dark:text-[#F0EDE8]"
          >
            <option value="">
              {isLoadingDoctors
                ? "Loading doctors..."
                : doctors.length === 0
                  ? "No doctors available"
                  : "Choose a doctor"}
            </option>
            {doctors.map((doctor) => (
              <option key={doctor.id} value={doctor.id}>
                {doctor.name} - {doctor.designation}
              </option>
            ))}
          </select>
        </div>

        {scheduleStep === "date" ? (
          <div className="animate-[fadeIn_0.25s_ease]">
            <p className="text-xs font-semibold uppercase text-[#B87B68] dark:text-[#D4B47A]">
              Step 1 of 2 {"\u2014"} Select Your Date
            </p>
            <label
              htmlFor="consultation-date"
              className="mt-2 block text-sm font-medium text-[#2B2B2B] dark:text-[#F0EDE8]"
            >
              Preferred Date
            </label>
            <DoctorAvailabilityDatePicker
              id="consultation-date"
              availability={selectedDoctor?.availability}
              value={preferredDate}
              onChange={(date) => {
                setPreferredDate(date);
                setTimeSlot("");
                setScheduleStep("time");
                setError("");
              }}
              className="mt-2"
            />
          </div>
        ) : (
          <div className="animate-[fadeIn_0.25s_ease]">
            <button
              type="button"
              onClick={() => {
                setScheduleStep("date");
                setPreferredDate("");
                setTimeSlot("");
                setError("");
              }}
              className="flex items-center gap-3 text-left text-sm font-medium text-[#2B2B2B] hover:text-[#B87B68] dark:text-[#F0EDE8] dark:hover:text-[#D4B47A]"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[#EADDCD] bg-white dark:border-[#3D3530] dark:bg-[#1A1814]">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>{formatFullDate(preferredDate)}</span>
            </button>
            <p className="mt-5 text-xs font-semibold uppercase text-[#B87B68] dark:text-[#D4B47A]">
              Step 2 of 2 {"\u2014"} Select Your Time
            </p>
            <TimeSlotSelector
              doctorId={doctorId}
              date={preferredDate}
              value={timeSlot}
              onChange={(value) => {
                setTimeSlot(value);
                setError("");
              }}
              compact
              showHeading={false}
            />
          </div>
        )}

        {error ? (
          <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm leading-6 text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
            {error}
          </p>
        ) : null}

        {scheduleStep === "time" && timeSlot ? (
          <button
            type="submit"
            disabled={
              isSubmitting ||
              isPricingLoading ||
              price <= 0 ||
              isLoadingDoctors ||
              doctors.length === 0
            }
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-md bg-[#2B2B2B] px-5 text-sm font-semibold text-[#F8F5F0] transition-colors hover:bg-[#884F38] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#F0EDE8] dark:text-[#141210] dark:hover:bg-[#D4B47A]"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Starting Payment...
              </>
            ) : isPricingLoading ? (
              <span className="h-4 w-40 animate-pulse rounded bg-white/25" />
            ) : price > 0 ? (
              `Book Now \u2014 ${price.toLocaleString("en-US")} BDT`
            ) : (
              "Price unavailable"
            )}
          </button>
        ) : null}

        <p className="text-center text-xs leading-5 text-[#6E6257] dark:text-[#B8AAA0]">
          Our team will call you to confirm the consultation time. No
          registration required.
        </p>
      </form>

      <style>{`
        .one-time-consultation-phone .PhoneInput {
          display: flex;
          align-items: center;
          gap: 10px;
          height: 44px;
          width: 100%;
          border-radius: 6px;
          border: 1px solid #EADDCD;
          background-color: #FFFFFF;
          padding: 0 12px;
          transition: border-color 0.2s ease, box-shadow 0.2s ease;
        }

        .one-time-consultation-phone .PhoneInput:focus-within {
          border-color: #B87B68;
          box-shadow: 0 0 0 1px #B87B68;
        }

        .one-time-consultation-phone .PhoneInputCountry {
          margin-right: 0;
        }

        .one-time-consultation-phone .PhoneInputCountrySelect {
          cursor: pointer;
        }

        .one-time-consultation-phone .PhoneInputCountryIcon {
          box-shadow: none;
        }

        .one-time-consultation-phone .PhoneInputCountrySelectArrow {
          color: #8C7967;
          opacity: 1;
        }

        .one-time-consultation-phone .PhoneInputInput {
          height: 100%;
          width: 100%;
          border: 0;
          background: transparent;
          color: #2B2B2B;
          font-size: 14px;
          outline: none;
          box-shadow: none;
        }

        .one-time-consultation-phone .PhoneInputInput::placeholder {
          color: #A69789;
        }

        .dark .one-time-consultation-phone .PhoneInput {
          border-color: #3D3530;
          background-color: #141210;
        }

        .dark .one-time-consultation-phone .PhoneInputCountrySelectArrow {
          color: #8A7D75;
        }

        .dark .one-time-consultation-phone .PhoneInputInput {
          color: #F0EDE8;
        }

        .dark .one-time-consultation-phone .PhoneInputInput::placeholder {
          color: #8A7D75;
        }
      `}</style>
    </section>
  );
}
