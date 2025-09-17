import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { z } from "zod";
import { createEventIdExtractor } from "@/middlewares";
import { EventAttachmentService } from "@/db/services/event-attachment.service";

export const deleteEventAttachmentHandler = factory.createHandlers(
  PermissionGuards.events.update({
    getEventId: createEventIdExtractor("body"),
  }),
  customZValidator(
    "json",
    z.object({
      organizerId: z.string().uuid(),
      eventId: z.string().uuid(),
      attachmentId: z.string().uuid(),
    }),
  ),

  async (c) => {
    try {
      const { attachmentId } = c.req.valid("json");

      await EventAttachmentService.deleteById(attachmentId);

      return c.json({ message: "Event attachment deleted successfully" });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error deleting event attachment", {
        module: "event",
        action: "handler:deleteEventAttachmentHandler",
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
