import { z } from "zod";

export const updateUserSchema = z.object({
  firstName: z.string().min(1).optional(),
  lastName: z.string().min(1).optional(),
  email: z.string().email().optional(),
  isShowInAttendees: z
    .enum(["true", "false"], { message: "this must be true or false" })
    .optional(),
  avatar: z.instanceof(File).optional(),
});

export type UpdateUserSchema = z.infer<typeof updateUserSchema>;
