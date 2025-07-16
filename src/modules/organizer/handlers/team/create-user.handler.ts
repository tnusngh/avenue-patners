import { z } from "zod";
import { UserService } from "@/db/services/user.service";
import factory from "@/lib/factory";
import logger from "@/lib/logger";
import { enforceAuthMiddleware } from "@/middlewares/enforce-auth-middleware";
import { getUserMiddleware } from "@/middlewares";

const E164_REGEX = /^\+[1-9]\d{1,14}$/;

const createUserSchema = z.object({
  firstName: z.string().min(1, "First name is required"),
  lastName: z.string().optional(),
  email: z.string().email("Invalid email address").max(100).trim().toLowerCase(),
  phoneNumber: z
    .string()
    .regex(E164_REGEX, "Phone number must be in E.164 format (e.g. +1234567890)")
    .trim(),
});

export const createUserHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  async (c) => {
    try {
      const body = await c.req.json();
      // Zod will lowercase/trim email and trim phoneNumber
      const { firstName, lastName = "", email, phoneNumber } = createUserSchema.parse(body);

      // Exclude soft-deleted users in lookups (TODO: implement in UserService)
      const userByEmail = await UserService.getByEmail(email, { excludeDeleted: true });
      const userByPhone = await UserService.getByPhoneNumber(phoneNumber, { excludeDeleted: true });

      // Conflict: email and phone belong to different users
      if (userByEmail && userByPhone && userByEmail.id !== userByPhone.id) {
        return c.json(
          {
            error:
              "Conflict: email and phone number belong to different users. Please resolve manually.",
          },
          409,
        );
      }

      let user = userByEmail || userByPhone;
      if (user) {
        // Optionally update missing fields if needed
        let updated = false;
        const updateData: any = {};
        if (!user.firstName && firstName) {
          updateData.firstName = firstName;
          updated = true;
        }
        if (!user.lastName && lastName) {
          updateData.lastName = lastName;
          updated = true;
        }
        if (!user.email && email) {
          updateData.email = email;
          updated = true;
        }
        if (!user.phoneNumber && phoneNumber) {
          updateData.phoneNumber = phoneNumber;
          updated = true;
        }
        if (updated) {
          user = await UserService.update(user.id, updateData);
        }
        return c.json({
          message: "User created successfully",
          user: {
            id: user.id,
            firstName: user.firstName,
            lastName: user.lastName,
            email: user.email,
          },
        });
      }
      // Create new user
      let newUser;
      try {
        [newUser] = await UserService.create(phoneNumber);
      } catch (err: any) {
        // Handle unique constraint violation (race condition)
        if (err.code === "23505") {
          // Postgres unique violation
          // Re-query for user
          user = await UserService.getByPhoneNumber(phoneNumber, { excludeDeleted: true });
          if (user) {
            return c.json({
              message: "User created successfully",
              user: {
                id: user.id,
                firstName: user.firstName,
                lastName: user.lastName,
                email: user.email,
              },
            });
          }
        }
        throw err;
      }
      // Update with firstName, lastName, email
      const createdUser = await UserService.update(newUser.id, {
        firstName,
        lastName,
        email,
      });
      return c.json({
        message: "User created successfully",
        user: {
          id: createdUser.id,
          firstName: createdUser.firstName,
          lastName: createdUser.lastName,
          email: createdUser.email,
        },
      });
    } catch (err: any) {
      if (err instanceof z.ZodError) {
        logger.warn("Validation error in create-user", {
          module: "organizer",
          issues: err.issues,
        });
        return c.json({ error: "Validation error", details: err.issues }, 400);
      }
      logger.error("Failed to create user", {
        module: "organizer",
        error: err.message || err,
      });
      return c.json({ error: "Internal server error" }, 500);
    }
  },
);
