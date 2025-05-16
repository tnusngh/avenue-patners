import factory from "@/lib/factory";
import { authMiddleware, customZValidator } from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import { z } from "zod";
import { UserSavedEventsService } from "@/db/services/users-saved-event.service";
import StatusCodes from "@/config/status-codes";

export const deleteSavedEventHandler = factory.createHandlers(
  authMiddleware,
  customZValidator(
    "param",
    z.object({
      id: z.string({ required_error: "Please enter an event ID" }).uuid("Invalid event ID"),
    }),
  ),
  async (c) => {
    try {
      const user = c.var.user;
      const { id } = c.req.valid("param");

      await UserSavedEventsService.deleteSavedEvent(user.id, id);

      return c.json(
        {
          message: "Event unsaved successfully",
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error in deleteSavedEventHandler", {
        module: "event",
        action: "handler:deleteSavedEventHandler",
        userId: c.var.user.id,
      });
    }
  },
);
