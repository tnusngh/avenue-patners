import { z } from "zod";

export const postOnboardingSchema = z.object({
  organizerName: z.string({ required_error: "Please enter the name of the organizer" }),
  organizerEmail: z.string().email(),
});

export type PostOnboardingSchema = z.infer<typeof postOnboardingSchema>;
