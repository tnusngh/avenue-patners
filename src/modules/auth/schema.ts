import { z } from "zod";

export const postLoginSchema = z.object({
  phoneNumber: z
    .string({ required_error: "Please enter a valid phone number" })
    .min(10, { message: "Please enter a valid phone number" })
    .max(15, { message: "Please enter a valid phone number" }),
});

export type PostLoginBodySchema = z.infer<typeof postLoginSchema>;
