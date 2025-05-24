import { z } from "zod";
import { UserRole } from "@/db/schema/user/users.db";

export const postChangeUserRoleSchema = z.object({
  userId: z.string({ required_error: "Please enter a user ID" }).uuid("Invalid user ID format"),
  role: z.nativeEnum(UserRole, {
    message: "User role can be either user or super_admin",
  }),
});
