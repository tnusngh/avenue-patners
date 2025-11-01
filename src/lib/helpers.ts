import parsePhoneNumberFromString from "libphonenumber-js";
import logger from "./logger";
import { PermissionKey } from "@/constants/permissions";

/**
 * Most ISO 4217 codes start with the same two letters as their ISO 3166 country code (e.g.
 * USD → US, INR → IN, AUD → AU). You can use that pattern if you don’t need perfect coverage:
 */
export function getLocaleFromCurrency(currency: string): string {
  // e.g. "INR" → "IN", "USD" → "US", "AUD" → "AU"
  const region = currency.slice(0, 2).toUpperCase();
  // default to English in that region
  return `en-${region}`;
}

/**
 * Get currency sign from currency code
 * @param currency code of the currency
 */
export function getCurrencySignFromCode(currency: string): string {
  const locale = getLocaleFromCurrency(currency);

  return new Intl.NumberFormat([locale, "en-US"], {
    style: "currency",
    currency,
    currencyDisplay: "symbol",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(0)[0];
}

/**
 * Format currency amount from cents to proper currency format
 * @param amountInCents amount in cents
 * @param currency currency code (default: USD)
 * @param locale locale for formatting (default: en-US)
 */
export function formatCurrency(
  amountInCents: number,
  currency: string = "USD",
  locale: string = "en-US",
): string {
  const amountInDollars = amountInCents / 100;

  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amountInDollars);
}

/**
 * Converts a date to UTC time representing midnight in the specified timezone
 *
 * Example: For date "2025-08-11" in "Pacific/Honolulu":
 * - Input: Aug 11, 2025 (any time)
 * - Output: UTC time when it's midnight Aug 11 in Honolulu (Aug 11 10:00 UTC)
 */
export function convertTimezoneToUTC(date: Date, timezone: string): Date {
  try {
    const year = date.getFullYear();
    const month = date.getMonth();
    const day = date.getDate();

    // Create midnight in the target timezone using a simple approach
    // We construct an ISO string and let the Date constructor handle timezone conversion
    const dateString = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

    // Create two dates: one assuming the date is in UTC, one in local time
    const utcMidnight = new Date(`${dateString}T00:00:00.000Z`);
    const localMidnight = new Date(`${dateString}T00:00:00.000`);

    // Calculate what time it would be in the target timezone
    const targetTimezoneTime = new Date(
      utcMidnight.toLocaleString("en-US", { timeZone: timezone }),
    );
    const utcTime = new Date(utcMidnight.toLocaleString("en-US", { timeZone: "UTC" }));

    // Calculate the offset between UTC and target timezone
    const offsetMs = utcTime.getTime() - targetTimezoneTime.getTime();

    // Apply the offset to get the UTC time that represents midnight in target timezone
    return new Date(localMidnight.getTime() + offsetMs);
  } catch (error) {
    logger.warn("Timezone conversion failed, using input date as-is", {
      module: "analytics",
      action: "convertTimezoneToUTC",
      timezone,
      error,
    });
    return date;
  }
}

export function formatPhoneNumber(phone: string) {
  const phoneNumber = parsePhoneNumberFromString(phone);

  if (!phoneNumber) {
    return {
      original: phone,
      isValid: false,
      country: null,
      countryCode: null,
      international: null,
      national: null,
    };
  }

  return {
    original: phone,
    isValid: phoneNumber.isValid(),
    country: phoneNumber.country,
    countryCode: phoneNumber.countryCallingCode ? "+" + phoneNumber.countryCallingCode : null,
    international: phoneNumber.formatInternational(),
    national: phoneNumber.formatNational(),
  };
}

/**
 * Recursively remove keys that have no meaningful data:
 * - false, null, undefined
 * - empty strings
 * - empty arrays
 * - empty objects (after pruning children)
 * Returns the pruned object/array/primitive or undefined if it becomes empty.
 */
export function deepPruneObject(value: unknown): unknown {
  // Primitives
  if (value === null || value === undefined) return undefined;
  if (typeof value === "boolean") return value ? true : undefined;
  if (typeof value === "string") return value.trim() === "" ? undefined : value;
  if (typeof value !== "object") return value; // numbers, bigint, symbol, function

  // Arrays
  if (Array.isArray(value)) {
    const prunedArr = value
      .map((item) => deepPruneObject(item))
      .filter((item) => item !== undefined);
    return prunedArr.length > 0 ? prunedArr : undefined;
  }

  // Objects
  const input = value as Record<string, unknown>;
  const prunedObj: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    const prunedVal = deepPruneObject(v);
    if (prunedVal !== undefined) {
      prunedObj[k] = prunedVal;
    }
  }
  return Object.keys(prunedObj).length > 0 ? prunedObj : undefined;
}

/**
 * This function will check if the user has required permission
 * @param organizerLevelPermissions organizer level permissions assigned to a user
 * @param eventLevelPermissions event level permissions assigned to a user
 * @param permission the permission which needs to be checked
 * @param level level on this the permission will be checked
 */
export function hasPermission(
  organizerLevelPermissions: PermissionKey[],
  eventLevelPermissions: PermissionKey[],
  permission: PermissionKey,
  level: "organizer" | "event",
) {
  if (organizerLevelPermissions.includes(PermissionKey.SYSTEM_ADMIN)) {
    return true;
  }

  if (level === "organizer" && organizerLevelPermissions.includes(permission)) {
    return true;
  }

  if (level === "event" && eventLevelPermissions.includes(permission)) {
    return true;
  }

  return false;
}

/**
 * Helper function to check if user has permission at either organizer or event level
 */
export function hasPermissionAtAnyLevel(
  organizerLevelPermissions: PermissionKey[],
  eventLevelPermissions: PermissionKey[],
  permission: PermissionKey,
) {
  return (
    hasPermission(organizerLevelPermissions, eventLevelPermissions, permission, "organizer") ||
    hasPermission(organizerLevelPermissions, eventLevelPermissions, permission, "event")
  );
}
