import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import { z } from "zod";
import { createEventIdExtractor } from "@/middlewares/enforce-permission.middleware";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { EventLineupService } from "@/db/services/event-lineup.service";

export const deleteEventLineupHandler = factory.createHandlers(
  PermissionGuards.events.update({
    getEventId: createEventIdExtractor("body"),
  }),
  customZValidator(
    "json",
    z.object({
      eventId: z.string({ message: "Please enter event id" }).uuid("Please enter a valid event id"),
      organizerId: z
        .string({ message: "Please enter organizer id" })
        .uuid("Please enter a valid organizer id"),
      lineupId: z
        .string({ message: "Please enter lineup id" })
        .uuid("Please enter a valid lineup id"),
    }),
  ),
  async (c) => {
    try {
      const { lineupId } = c.req.valid("json");

      await EventLineupService.deleteById(lineupId);

      return c.json({ message: "Event lineup deleted successfully" });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error deleting event lineup", {
        module: "event",
        action: "deleteEventLineupHandler",
        error: err,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        message: "Internal server error",
      });
    }
  },
);
