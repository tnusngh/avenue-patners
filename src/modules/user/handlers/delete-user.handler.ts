import factory from "@/lib/factory";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { customZValidator, enforceAuthMiddleware } from "@/middlewares";
import { z } from "zod";
import { UserService } from "@/db/services/user.service";
import { UserRole } from "@/db/schema";
import { db } from "../../../db/connection";
import { UserSavedEventsService } from "../../../db/services/users-saved-event.service";
import { EventTicketTransactionService } from "../../../db/services/event-ticket-transaction.service";

export const deleteUserHandler = factory.createHandlers(
  enforceAuthMiddleware,
  customZValidator(
    "json",
    z.object({
      userId: z.string().uuid(),
    }),
  ),
  async (c) => {
    try {
      const { userId } = c.req.valid("json");

      // check if same user is trying to delete
      if (userId !== c.var.user.id && c.var.user.role !== UserRole.SUPER_ADMIN) {
        throw new HTTPException(StatusCodes.HTTP_403_FORBIDDEN, {
          res: c.json({ message: "You are not authorized to delete this user" }),
        });
      }

      await db.transaction(async (tx) => {
        // mark account as deleted
        await UserService.deleteById(userId, { tx });

        // remove personal data
        await UserService.update(
          userId,
          {
            avatarUrl: null,
            firstName: null,
            lastName: null,
            email: null,
            isShowInAttendees: false,
            updatedAt: new Date(),
          },
          { tx },
        );

        // delete saved events
        const savedEvents = await UserSavedEventsService.getSavedEventsByUserId(userId, { tx });

        await Promise.all(
          savedEvents.map((event) =>
            UserSavedEventsService.deleteSavedEvent(userId, event.id, { tx }),
          ),
        );

        // delete transactions associated with the user
        const transactions = await EventTicketTransactionService.getByCustomerId(userId, { tx });

        await Promise.all(
          transactions.map((transaction) =>
            EventTicketTransactionService.deleteForUserById(transaction.id, { tx }),
          ),
        );
      });

      return c.json({
        message: "User deleted successfully",
      });
    } catch (err) {
      console.log(err);
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error deleting user", {
        module: "user",
        action: "deleteUserHandler",
        error: err,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
