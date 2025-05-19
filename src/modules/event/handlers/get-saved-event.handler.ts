import factory from "@/lib/factory";
import { enforceAuthMiddleware, getUserMiddleware } from "@/middlewares";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { UserSavedEventsService } from "@/db/services/users-saved-event.service";

/**
 * Handler to get all saved events for a user
 */
export const getSavedEventHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  async (c) => {
    try {
      const user = c.var.user;

      const savedEvents = await UserSavedEventsService.getSavedEventsByUserId(user.id);

      return c.json(
        {
          message: "Saved events fetched successfully",
          payload: savedEvents,
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error in getSavedEventHandler", {
        module: "event",
        action: "handler:getSavedEventHandler",
        userId: c.var.user.id,
      });
      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
