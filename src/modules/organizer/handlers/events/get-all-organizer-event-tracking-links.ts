import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import { z } from "zod";
import { TrackingLinksService } from "../../../../db/services/tracking-link.service";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";

export const getAllOrganizerEventTrackingLinksHandler = factory.createHandlers(
  PermissionGuards.events.read(),
  PermissionGuards.events.trackingLinks.read(),
  customZValidator(
    "param",
    z.object({
      organizerId: z
        .string({ required_error: "Organizer id is required" })
        .uuid({ message: "Please enter a valid organizer id" }),
      eventId: z
        .string({ required_error: "Event id is required" })
        .uuid({ message: "Please enter a valid event id" }),
    }),
  ),
  async (c) => {
    const { organizerId, eventId } = c.req.valid("param");
    try {
      const result = await TrackingLinksService.getAllByOrganizerIdAndEventId(
        organizerId,
        eventId,
        {
          serialize: true,
          withStats: true,
        },
      );

      // Fallback for when withStats is false (shouldn't happen here)
      return c.json({
        message: "Tracking links fetched successfully",
        payload: {
          trackingLinks: result.trackingLinks,
          meta: {
            stats: result.stats,
          },
        },
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error getting all organizer event tracking links", {
        module: "organizer",
        action: "handler:getAllOrganizerEventTrackingLinksHandler",
        organizerId,
        eventId,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
