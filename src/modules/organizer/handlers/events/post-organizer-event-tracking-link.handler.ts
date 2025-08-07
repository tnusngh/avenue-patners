import { HTTPException } from "hono/http-exception";
import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { z } from "zod";
import { TrackingLinksService } from "@/db/services/tracking-link.service";

export const postOrganizerEventTrackingLinkHandler = factory.createHandlers(
  PermissionGuards.events.trackingLinks.create(),
  customZValidator(
    "param",
    z.object({
      organizerId: z.string({ required_error: "Organizer id is required" }).uuid({
        message: "Please enter a valid organizer id",
      }),
      eventId: z.string({ required_error: "Event id is required" }).uuid({
        message: "Please enter a valid event id",
      }),
    }),
  ),
  customZValidator(
    "json",
    z.object({
      link: z.string().optional(),
      title: z.string({ required_error: "Title is required" }),
      description: z.string().optional(),
    }),
  ),
  async (c) => {
    try {
      const { link, title, description } = c.req.valid("json");
      const { organizerId, eventId } = c.req.valid("param");

      // Generate link from title if not provided
      const finalLink = link || title.toLowerCase().replace(/\s+/g, "-");

      // check if tracking link with same title and event id already exists
      const existingTrackingLink = await TrackingLinksService.getByEventIdAndLink(
        eventId,
        finalLink,
      );

      if (existingTrackingLink) {
        throw new HTTPException(StatusCodes.HTTP_409_CONFLICT, {
          res: c.json({ message: "Tracking link with same title and event id already exists" }),
        });
      }

      await TrackingLinksService.create({
        eventId,
        link: finalLink,
        title,
        organizerId,
        description,
      });

      return c.json({
        message: "Tracking link created successfully",
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error creating tracking link", {
        module: "trackingLink",
        action: "create",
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
