import factory from "@/lib/factory";
import { EventService } from "@/db/services/event.service";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { customZValidator } from "@/middlewares/validate-request.middleware";
import { postEventSchema } from "../event.schema";
import logger from "@/lib/logger";
import {
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  getUserMiddleware,
} from "@/middlewares";
import { hash } from "bcrypt";
import { OrganizerService } from "@/db/services/organizer.service";
import { enforceSameOrganizer } from "../../../middlewares/enforce-same-organizer.middleware";

/**
 * Create a new event
 */
export const postEventHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  enforceSameOrganizer("value", "organizerId"),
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
        categoryId,
        venueName,
        venueAddress,
        eventDescription,
        refundPolicy,
        isDiscoverable,
        isActive,
        isShowAttendee,
        isPublic,
        eventFlyer,
        lineUps,
        eventSlug,
        tickets,
        attachments,
        organizerId,
        latitude,
        longitude,
      } = c.req.valid("json");

      // check if organizerId is that id which is linked to the user
      const organizer = await OrganizerService.getById(organizerId);
      if (!organizer) {
        throw new HTTPException(StatusCodes.HTTP_403_FORBIDDEN, {
          res: c.json({ message: "You are not authorized to create this event" }),
        });
      }

      if (organizer && !organizer.isStripeOnboarded) {
        throw new HTTPException(StatusCodes.HTTP_403_FORBIDDEN, {
          res: c.json({
            message: "You can't create event if you are not onboarded on stripe",
          }),
        });
      }

      const transformedTickets = await Promise.all(
        tickets.map(async (ticket) => ({
          ...ticket,
          password: ticket.password ? await hash(ticket.password, 10) : undefined,
        })),
      );

      const totalTickets = tickets.reduce((acc, ticket) => acc + ticket.quantity, 0);

      const event = await EventService.create({
        name: eventName,
        type: eventType,
        timezone,
        startDate,
        endDate,
        openTime,
        categoryId,
        venueAddress,
        venueName,
        description: eventDescription,
        slug: eventSlug,
        country: organizer.country,
        currency: organizer.currency,
        refundPolicy,
        organizerId,
        flyer: eventFlyer,
        isDiscoverable,
        isActive,
        isShowAttendee,
        isPublic,
        createdAt: new Date(),
        latitude,
        longitude,
        stats: {
          totalTicketsAmount: totalTickets,
          totalOrganizerEarnings: 0,
          totalPlatformEarnings: 0,
          totalRefundAmount: 0,
          successRate: 0,
          totalTicketsSold: 0,
        },
        lineUps: lineUps?.map((lineUp) => ({
          ...lineUp,
          artistFlyer: lineUp.artistFlyer || "",
        })),
        attachments: attachments?.map((attachment) => ({
          url: attachment.attachmentUrl,
          type: attachment.attachmentType,
        })),
        tickets: transformedTickets,
      });

      logger.info("Event created successfully", {
        module: "event",
        action: "handler:postEventHandler",
        eventId: event.id,
        userId: c.var.user.id,
        organizerId: organizerId,
      });

      return c.json({ message: "Event created successfully" }, StatusCodes.HTTP_201_CREATED);
    } catch (err: any) {
      if (err instanceof HTTPException) {
        throw err;
      }

      if (
        err.cause.code === StatusCodes.DB_UNIQUE_VIOLATION ||
        err.code === StatusCodes.DB_UNIQUE_VIOLATION
      ) {
        throw new HTTPException(StatusCodes.HTTP_409_CONFLICT, {
          res: c.json({
            message: "Event slug already exists",
            errors: {
              slug: "Event slug already exists",
            },
          }),
        });
      }

      logger.error("Error creating event in postEventHandler", {
        module: "event",
        action: "handler:postEventHandler",
        error: err,
      });
      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal Server Error" }),
      });
    }
  },
);
