import { z } from "zod";

export const postLoginSchema = z.object({
  phoneNumber: z
    .string({ required_error: "Please enter a valid phone number" })
    .min(10, { message: "Please enter a valid phone number" })
    .max(15, { message: "Please enter a valid phone number" }),
});

export type PostLoginBodySchema = z.infer<typeof postLoginSchema>;

export const postVerifyOtpSchema = z.object({
  phoneNumber: z.string({ required_error: "Please enter a valid phone number" }),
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
