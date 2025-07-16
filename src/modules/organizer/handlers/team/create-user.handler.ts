import { z } from "zod";
import { UserService } from "@/db/services/user.service";
import factory from "@/lib/factory";
import logger from "@/lib/logger";
import { enforceAuthMiddleware } from "@/middlewares/enforce-auth-middleware";
import { getUserMiddleware } from "@/middlewares";

const createUserSchema = z.object({
  firstName: z.string().min(1, "First name is required"),
  lastName: z.string().optional(),
  email: z.string().email("Invalid email address"),
  phoneNumber: z.string().min(1, "Phone number is required"),
});

export const createUserHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  async (c) => {
    try {
      const body = await c.req.json();
      const { firstName, lastName = "", email, phoneNumber } = createUserSchema.parse(body);

      // Check if user exists by email
      let user = await UserService.getByEmail(email);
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
      const [newUser] = await UserService.create(phoneNumber);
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
