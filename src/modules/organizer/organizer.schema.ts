import { z } from "zod";

export const postOnboardingSchema = z.object({
  organizerName: z
    .string({ required_error: "Please enter the name of the organizer" })
    .min(1, "Organizer name is required")
    .max(100, "Organizer name must be less than 100 characters")
    .trim(),
  organizerEmail: z
    .string()
    .email("Please enter a valid email address")
    .max(100, "Email must be less than 100 characters")
    .trim()
    .toLowerCase(),
});

export type PostOnboardingSchema = z.infer<typeof postOnboardingSchema>;

export const postRestrictOrganizerCustomerSchema = z.object({
  customerId: z
    .string({ required_error: "Please enter the customer id" })
    .uuid({ message: "Please enter a valid customer id" }),
});
