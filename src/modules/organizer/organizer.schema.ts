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
  organizerCountry: z.string({ required_error: "please provide organizers country" }),
  organizerCurrency: z.string({ required_error: "please provide organizer opted currency" }),
});

export const postRestrictOrganizerCustomerSchema = z.object({
  customerId: z
    .string({ required_error: "Please enter the customer id" })
    .uuid({ message: "Please enter a valid customer id" }),
});

export const patchUpdateOrganizerProfileSchema = z.object({
  name: z.string().optional(),
  email: z.string().optional(),
  phone: z.string().optional(),
  slug: z.string().optional(),
  profileImage: z.string().optional(),
  coverImage: z.string().optional(),
  website: z.string().optional(),
  bio: z.string().optional(),
  country: z.string().optional(),
  socials: z
    .object({
      id: z.string().uuid().optional(),
      title: z.string({ required_error: "Please enter the title of the social" }),
      link: z
        .string({ required_error: "Please enter the url of the social" })
        .url("Please enter a valid url"),
    })
    .array()
    .max(10, "You can only have a maximum of 10 socials")
    .optional(),
});
