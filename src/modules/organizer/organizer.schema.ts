import { z } from "zod";
import { REGEX_PATTERNS } from "@/constants/regex-patterns";

export const postOnboardingSchema = z.object({
  name: z
    .string({ required_error: "Please enter the name of the organizer" })
    .min(1, "Organizer name is required")
    .max(100, "Organizer name must be less than 100 characters")
    .trim(),
  email: z
    .string()
    .email("Please enter a valid email address")
    .max(100, "Email must be less than 100 characters")
    .trim()
    .toLowerCase(),
  phone: z
    .string()
    .regex(REGEX_PATTERNS.PHONE, {
      message: "Please enter phone number in correct format eg: +1234567890",
    })
    .optional(),
  profileImage: z.string().regex(REGEX_PATTERNS.ASSET_URL).optional(),
  coverImage: z.string().regex(REGEX_PATTERNS.ASSET_URL).optional(),
  slug: z.string({ message: "Please enter a valid slug" }).regex(REGEX_PATTERNS.SLUG),
  website: z.string().url({ message: "Please enter a valid url" }).optional(),
  bio: z.string().optional(),
  country: z
    .string({ required_error: "please provide organizers country" })
    .uuid("Please enter a valid country"),
  currency: z.string({ required_error: "please provide organizer opted currency" }),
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
  profileImage: z.string().regex(REGEX_PATTERNS.ASSET_URL).optional(),
  coverImage: z.string().regex(REGEX_PATTERNS.ASSET_URL).optional(),
  website: z.string().optional(),
  bio: z.string().optional(),
  socials: z
    .object({
      id: z.string().uuid().optional(),
      title: z.string({ required_error: "Please enter the title of the social" }),
      link: z
        .string({ required_error: "Please enter the url of the social" })
        .refine((val) => val === "" || z.string().url().safeParse(val).success, {
          message: "Please enter a valid url",
        }),
    })
    .array()
    .max(10, "You can only have a maximum of 10 socials")
    .optional(),
});
