import { db } from "@/lib/db";

export const PRODUCT_DISCOUNT_PERCENT = "product_discount_percent";
export const PRODUCT_DISCOUNT_ENABLED = "product_discount_enabled";
export const PRODUCT_DISCOUNT_LABEL = "product_discount_label";
export const COD_ENABLED = "cod_enabled";
export const COD_INSIDE_DHAKA_ONLY = "cod_inside_dhaka_only";
export const DELIVERY_CHARGE_INSIDE_DHAKA =
  "delivery_charge_inside_dhaka";
export const DELIVERY_CHARGE_OUTSIDE_DHAKA =
  "delivery_charge_outside_dhaka";
export const MEMBERSHIP_CLASSIC_PRICE = "membership_classic_price";
export const MEMBERSHIP_SIGNATURE_PRICE = "membership_signature_price";
export const MEMBERSHIP_SIGNATURE_ORIGINAL = "membership_signature_original";
export const MEMBERSHIP_CRYSTAL_PRICE = "membership_crystal_price";
export const MEMBERSHIP_PLATINUM_PRICE = "membership_platinum_price";
export const ONE_TIME_CONSULTATION_ENABLED = "one_time_consultation_enabled";
export const ONE_TIME_CONSULTATION_PRICE = "one_time_consultation_price";
export const ONE_TIME_CONSULTATION_ORIGINAL_PRICE =
  "one_time_consultation_original_price";
export const ONE_TIME_CONSULTATION_OFFER_LABEL =
  "one_time_consultation_offer_label";
export const ONE_TIME_CONSULTATION_OFFER_ENABLED =
  "one_time_consultation_offer_enabled";
export const ONE_TIME_CONSULTATION_OFFER_EXPIRY =
  "one_time_consultation_offer_expiry";

export async function getSetting(key: string): Promise<string | null> {
  const setting = await db.appSetting.findUnique({
    where: { key },
    select: { value: true },
  });

  return setting?.value ?? null;
}

export async function getSettings(
  keys: string[],
): Promise<Record<string, string>> {
  if (keys.length === 0) {
    return {};
  }

  const settings = await db.appSetting.findMany({
    where: {
      key: {
        in: keys,
      },
    },
    select: {
      key: true,
      value: true,
    },
  });

  return settings.reduce<Record<string, string>>((values, setting) => {
    values[setting.key] = setting.value;
    return values;
  }, {});
}

export function parseSettingBoolean(value: string | null | undefined) {
  return ["true", "1", "yes", "on"].includes(value?.trim().toLowerCase() ?? "");
}

export async function isOneTimeConsultationEnabled(): Promise<boolean> {
  return parseSettingBoolean(
    (await getSetting(ONE_TIME_CONSULTATION_ENABLED)) ?? "true",
  );
}

export async function updateSetting(
  key: string,
  value: string,
  updatedBy?: string,
): Promise<void> {
  await db.appSetting.upsert({
    where: { key },
    update: {
      value,
      updatedBy,
    },
    create: {
      key,
      value,
      updatedBy,
    },
  });
}

export async function getProductDiscount(): Promise<{
  enabled: boolean;
  percent: number;
  label: string;
}> {
  const settings = await getSettings([
    PRODUCT_DISCOUNT_PERCENT,
    PRODUCT_DISCOUNT_ENABLED,
    PRODUCT_DISCOUNT_LABEL,
  ]);
  const enabledValue =
    settings[PRODUCT_DISCOUNT_ENABLED]?.trim().toLowerCase() ?? "";
  const rawPercent = Number(settings[PRODUCT_DISCOUNT_PERCENT] ?? 0);

  return {
    enabled: ["true", "1", "yes", "on"].includes(enabledValue),
    percent: Number.isFinite(rawPercent) ? rawPercent : 0,
    label: settings[PRODUCT_DISCOUNT_LABEL] ?? "",
  };
}
