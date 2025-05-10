import { z } from "zod";

export const postCommonCountrySchema = z.object({
  name: z.string({ message: "Name is required" }).trim().min(1, { message: "Name is required" }),
  code: z.string({ message: "Code is required" }).trim().min(1, { message: "Code is required" }),
  nationality: z
    .string({ message: "Nationality is required" })
    .trim()
    .min(1, { message: "Nationality is required" }),
  currency: z
    .string({ message: "Currency is required" })
    .trim()
    .min(1, { message: "Currency is required" }),
  phoneCode: z
    .string({ message: "Phone code is required" })
    .trim()
    .min(1, { message: "Phone code is required" }),
});

export const updateCommonCountrySchema = postCommonCountrySchema.partial();
