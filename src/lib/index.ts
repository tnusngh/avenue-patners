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
