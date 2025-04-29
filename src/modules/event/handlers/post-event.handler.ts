import factory from "@/lib/factory";
import { generateSlug } from "@/lib";
import { v4 as uuid } from "uuid";
import { EventService } from "@/db/services/event.service";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { customZValidator } from "@/middlewares/validate-request.middleware";
import { postEventSchema } from "../event.schema";
import logger from "@/lib/logger";
import { authMiddleware, checkOrganizerMiddleware } from "@/middlewares";

export const postEventHandler = factory.createHandlers(
  authMiddleware,
  checkOrganizerMiddleware,
  customZValidator("json", postEventSchema),
  async (c) => {
    try {
      const {
        eventName,
        eventType,
        timezone,
        startDate,
        endDate,
        openTime,
        category,
        venueName,
        venueAddress,
        eventDescription,
        refundPolicy,
        currency,
        country,
        isLive,
        isActive,
        isShowAttendee,
        isPublic,
        eventFlyer,
        lineUps,
      } = c.req.valid("json");

      const organizerId = c.var.organizerId;

      // create a unique slug for the event
      const slug = generateSlug(eventName, uuid());

      await EventService.create({
        eventName,
        eventType,
        timezone,
        startDate: new Date(startDate),
        endDate: new Date(endDate),
        openTime,
        category,
        venueAddress,
        venueName,
        eventDescription,
        eventSlug: slug,
        country,
        currency,
        refundPolicy,
        organizerId,
        eventFlyer,
        isLive: Boolean(isLive),
        isActive: Boolean(isActive),
        isShowAttendee: Boolean(isShowAttendee),
        isPublic: Boolean(isPublic),
        createdAt: new Date(),
        lineUps,
      });

      return c.json({ message: "Event created successfully" }, StatusCodes.HTTP_201_CREATED);
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error creating event in postEventHandler", err);
      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal Server Error" }),
      });
    }
  },
);
