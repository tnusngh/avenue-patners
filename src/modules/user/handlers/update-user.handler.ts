import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares/validate-request.middleware";
import { updateUserSchema } from "../user.schema";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { UserService } from "@/db/services/user.service";
import logger from "@/lib/logger";
import { enforceAuthMiddleware, getUserMiddleware } from "../../../middlewares";
import StripeService from "@/lib/stripe";

/**
 * @description This handler is used to update the user's profile
 *
 * @param c - The context object
 * @returns The updated user
 */
export const updateUserHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  customZValidator("json", updateUserSchema),
  async (c) => {
    try {
      const { firstName, lastName, email, isShowInAttendees, avatarUrl } = c.req.valid("json");

      // Get user from session
      const user = c.get("user");

      if (!user.id) {
        throw new HTTPException(StatusCodes.HTTP_401_UNAUTHORIZED, {
          res: c.json({ message: "You must be logged in to access this resource" }, 401),
        });
      }

      // Check if user exists
      const existingUser = await UserService.getById(user.id);

      if (!existingUser) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: "User not found" }, 404),
        });
      }

      // Update user in database
      const updatedUser = await UserService.update(user.id, {
        firstName,
        lastName,
        email,
        isShowInAttendees: isShowInAttendees ?? false,
        avatarUrl,
        updatedAt: new Date(),
      });

      // If user has a Stripe customer ID, update their details in Stripe
      if (updatedUser.stripeCustomerId) {
        const stripeService = new StripeService();
        await stripeService.updateCustomerDetails(updatedUser.stripeCustomerId, {
          email: email ?? updatedUser.email ?? undefined,
          name: `${firstName ?? updatedUser.firstName} ${lastName ?? updatedUser.lastName}`,
          phone: updatedUser.phoneNumber,
        });
      }

      logger.info("User updated successfully", {
        module: "user",
        action: "handler:updateUserHandler",
        userId: user.id,
      });

      return c.json(
        {
          message: "User updated successfully",
          payload: UserService.serialize(updatedUser),
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }

      logger.error("Error updating user profile", {
        module: "user",
        action: "handler:updateUserHandler",
        error: error,
      });
      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Error updating user profile" }, 500),
      });
    }
  },
);
