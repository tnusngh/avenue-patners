import { z } from "zod";

export const updateUserSchema = z.object({
  firstName: z
    .string()
    .min(1, "First name is required")
    .max(50, "First name must be less than 50 characters")
    .trim()
    .optional(),
  lastName: z
    .string()
    .min(1, "Last name is required")
    .max(50, "Last name must be less than 50 characters")
    .trim()
    .optional(),
  email: z
    .string()
    .email("Please enter a valid email address")
    .max(100, "Email must be less than 100 characters")
    .trim()
    .toLowerCase()
    .optional(),
  isShowInAttendees: z.boolean({ required_error: "This must be true or false" }).optional(),
  avatarUrl: z.string().optional(),
});

export type UpdateUserSchema = z.infer<typeof updateUserSchema>;
