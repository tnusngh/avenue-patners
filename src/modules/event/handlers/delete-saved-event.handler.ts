import factory from "@/lib/factory";
import { enforceAuthMiddleware, customZValidator, getUserMiddleware } from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import { z } from "zod";
import { UserSavedEventsService } from "@/db/services/users-saved-event.service";
import StatusCodes from "@/config/status-codes";
import { EventService } from "../../../db/services/event.service";

export const deleteSavedEventHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  customZValidator(
    "param",
    z.object({
      slug: z.string({ required_error: "Please enter an event slug" }),
    }),
  ),
  async (c) => {
    try {
      const user = c.var.user;
      const { slug } = c.req.valid("param");

      const event = await EventService.getBySlug(slug);

      if (!event) {
        return c.json({ message: "Event not found" }, StatusCodes.HTTP_404_NOT_FOUND);
      }

      await UserSavedEventsService.deleteSavedEvent(user.id, event.id);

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
