import factory from "@/lib/factory";
import { enforceAuthMiddleware } from "@/middlewares";
import { UserService } from "@/db/services/user.service";
import { OrganizerService } from "@/db/services/organizer.service";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { getUserMiddleware } from "@/middlewares/get-user.middleware";
import { UserSavedEventsService } from "../../../db/services/users-saved-event.service";
import { EventTicketTransactionService } from "../../../db/services/event-ticket-transaction.service";

/**
 * @description This handler is used to get the logged in user's details
 *
 * @param c - The context object
 * @returns The logged in user's details
 */
export const getLoggedInUserHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  async (c) => {
    try {
      const user = c.var.user;
      if (!user) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: "User not found" }),
        });
      }

      const organizers = await OrganizerService.getAllAccessibleByUserId(user.id, {
        serialize: true,
        withSocials: true,
        userRole: user.role,
      });

      const savedEventsCount = await UserSavedEventsService.getSavedEventsCountByUserId(user.id);
      const transactionsCount = await EventTicketTransactionService.getCountByUserId(user.id);

      return c.json(
        {
          message: "User details",
          payload: {
            user: { ...UserService.serialize(user), savedEventsCount, transactionsCount },
            organizers: organizers,
          },
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }

      logger.error("Error getting user details", {
        module: "auth",
        action: "handler:getLoggedInUserHandler",
        error: error,
      });
      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Error getting user details" }),
      });
    }
  },
);
