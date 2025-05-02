import factory from "@/lib/factory";
import { EventService } from "@/db/services/event.service";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { customZValidator } from "@/middlewares/validate-request.middleware";
import { postEventSchema } from "../event.schema";
import logger from "@/lib/logger";
import { authMiddleware, checkOrganizerMiddleware } from "@/middlewares";
import { DatabaseError } from "pg";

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
        eventSlug,
        tickets,
      } = c.req.valid("json");

      const organizerId = c.var.organizer.id;

      const event = await EventService.create({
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
        eventSlug,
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
        tickets: tickets.map((ticket) => ({
          ...ticket,
          startDate: new Date(ticket.startDate),
          endDate: new Date(ticket.endDate),
        })),
      });

      logger.info("Event created successfully", {
        module: "event",
        action: "handler:postEventHandler",
        eventId: event.id,
        userId: c.var.user.id,
        organizerId: organizerId,
      });

      return c.json({ message: "Event created successfully" }, StatusCodes.HTTP_201_CREATED);
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      if (err instanceof DatabaseError) {
        if (err.code === StatusCodes.DB_UNIQUE_VIOLATION) {
          throw new HTTPException(StatusCodes.HTTP_409_CONFLICT, {
            res: c.json({ message: "Event slug already exists" }),
          });
        }
      }

      logger.error("Error creating event in postEventHandler", {
        module: "event",
        action: "handler:postEventHandler",
        error: err instanceof Error ? err.message : "Unknown error",
      });
      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal Server Error" }),
      });
    }
  },
);
