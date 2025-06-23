import { z } from "zod";
import { REGEX_PATTERNS } from "@/constants/regex-patterns";

export const postLoginSchema = z.object({
  phoneNumber: z
    .string({ required_error: "Please enter a valid phone number" })
    .regex(REGEX_PATTERNS.PHONE, {
      message: "Please enter a valid phone number with country code (e.g. +12345678901)",
    }),
});

export type PostLoginBodySchema = z.infer<typeof postLoginSchema>;

export const postVerifyOtpSchema = z.object({
  phoneNumber: z
    .string({ required_error: "Please enter a valid phone number" })
    .regex(REGEX_PATTERNS.PHONE, {
      message: "Please enter a valid phone number with country code (e.g. +12345678901)",
    }),
  otp: z
    .string({ required_error: "Please enter the OTP" })
    .min(6, { message: "Invalid OTP" })
    .max(6, { message: "Invalid OTP" }),
});

export type PostVerifyOtpBodySchema = z.infer<typeof postVerifyOtpSchema>;

export const postRefreshTokenSchema = z.object({
  refreshToken: z.string({ required_error: "Please enter the refresh token" }),
});

export type PostRefreshTokenBodySchema = z.infer<typeof postRefreshTokenSchema>;
