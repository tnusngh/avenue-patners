/**
 * This file contains small utility functions that are used throughout the project and don't need a special file for them.
 */

import crypto from "crypto";

export function generateOTP(length: number) {
  // Generate a cryptographically secure random OTP of specified length
  const digits = crypto
    .randomBytes(length)
    .toString("hex")
    .split("")
    .map((char) => parseInt(char, 16))
    .filter((num) => !isNaN(num))
    .slice(0, length)
    .join("");

  return digits;
}

/**
 * Generate a slug from a list of strings
 *
 * @example
 * generateSlug("Hello", "World") => "hello-world"
 * generateSlug("Hello", "World", "!") => "hello-world-!"
 *
 * @param params - The strings to generate a slug from
 * @returns The slug
 */
export function generateSlug(...params: (string | number)[]) {
  return params
    .filter((param) => param.toString().trim() !== "")
    .map((param) => param.toString().toLowerCase().trim().replace(/\s+/g, "-"))
    .join("-");
}

/**
 * Convert an enum to a pgEnum
 *
 * @example
 * enumToPgEnum(EventType) => ["TICKETED", "RSVP"]
 *
 * @param myEnum - The enum to convert
 * @returns The pgEnum
 */
export function enumToPgEnum<T extends Record<string, string>>(
  myEnum: T,
): [T[keyof T], ...T[keyof T][]] {
  return Object.values(myEnum).map((value: string) => `${value}`) as [T[keyof T], ...T[keyof T][]];
}
