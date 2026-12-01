import { db } from "@/lib/db";
import { getProductDiscount as getMembershipProductDiscount } from "@/lib/membershipDiscounts";
import { getProductDiscount as getGlobalProductDiscount } from "@/lib/settings";

export async function getCheckoutProductDiscount(userId?: string) {
  const [global, membership] = await Promise.all([
    getGlobalProductDiscount(),
    userId
      ? db.membership.findFirst({
          where: {
            userId,
            status: "ACTIVE",
            expiresAt: { gt: new Date() },
            tier: { in: ["CRYSTAL", "PLATINUM"] },
          },
          select: { tier: true },
          orderBy: { createdAt: "desc" },
        })
      : null,
  ]);
  const globalPercent = global.enabled ? Math.min(100, Math.max(0, global.percent)) : 0;
  const membershipPercent = getMembershipProductDiscount(membership?.tier);
  const percent = Math.max(globalPercent, membershipPercent);
  const label = membership && membershipPercent >= globalPercent
    ? `${membership.tier} membership discount`
    : global.label.trim() || "global product discount";

  return { percent, globalPercent, label: percent > 0 ? label : null };
}

export function calculateProductDiscountAmount(subtotal: number, percent: number) {
  return Math.round((subtotal * percent) / 100);
}
