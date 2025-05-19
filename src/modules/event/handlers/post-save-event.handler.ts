import { HTTPException } from "hono/http-exception";
import factory from "@/lib/factory";
import { enforceAuthMiddleware, customZValidator, getUserMiddleware } from "@/middlewares";
import { postSaveEventSchema } from "../event.schema";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { UserSavedEventsService } from "@/db/services/users-saved-event.service";
import { EventService } from "@/db/services/event.service";

export const postSaveEventHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  customZValidator("json", postSaveEventSchema),
  async (c) => {
    try {
      const { eventSlug } = c.req.valid("json");
      const user = c.var.user;

      const event = await EventService.getBySlug(eventSlug);

      if (!event) {
        return c.json({ message: "Event not found" }, StatusCodes.HTTP_404_NOT_FOUND);
      }

      // check if event is already saved
      const savedEvent = await UserSavedEventsService.getSavedEventById(user.id, event.id);

      if (savedEvent) {
        return c.json({ message: "Event is already saved" }, StatusCodes.HTTP_409_CONFLICT);
      }

      await UserSavedEventsService.create({
        eventId: event.id,
        userId: user.id,
      });

      logger.info("User saved event created", {
        module: "event",
        action: "handler:postSaveEventHandler",
        userId: user.id,
        eventId: event.id,
      });

      return c.json(
        {
          message: "Event saved successfully",
        },
        StatusCodes.HTTP_201_CREATED,
      );
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error in postSaveEventHandler", {
        module: "event",
        action: "handler:postSaveEventHandler",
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
