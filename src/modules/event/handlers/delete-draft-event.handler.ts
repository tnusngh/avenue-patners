import factory from "@/lib/factory";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { createEventIdExtractor, customZValidator, PermissionGuards } from "@/middlewares";
import { z } from "zod";
import { EventService } from "@/db/services/event.service";
import { EventStatus } from "@/db/schema/event/events.db";

export const deleteDraftEventHandler = factory.createHandlers(
  PermissionGuards.events.delete({ getEventId: createEventIdExtractor("body") }),
  customZValidator(
    "json",
    z.object({
      eventId: z.string().uuid(),
      organizerId: z.string().uuid(),
    }),
  ),
  async (c) => {
    const { eventId } = c.req.valid("json");
    try {
      // check if event is default
      const event = await EventService.getById(eventId);

      if (!event) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: "Event not found",
          }),
        });
      }

      if (event.status !== EventStatus.DRAFT) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "You cannot delete a non-draft event",
          }),
        });
      }

      await EventService.hardDeleteById(eventId);

      return c.json({
        message: "Event deleted successfully",
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error deleting draft event", {
        module: "event",
        action: "handler:deleteDraftEventHandler",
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
