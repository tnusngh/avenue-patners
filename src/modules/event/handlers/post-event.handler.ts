import factory from "@/lib/factory";
import { EventService } from "@/db/services/event.service";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { customZValidator } from "@/middlewares/validate-request.middleware";
import { postEventSchema } from "../event.schema";
import logger from "@/lib/logger";
import { PermissionGuards } from "@/middlewares";
import { hash } from "bcrypt";
import { OrganizerService } from "@/db/services/organizer.service";
import { EventStatus } from "@/db/schema/event/events.db";

/**
 * Create a new event
 */
export const postEventHandler = factory.createHandlers(
  PermissionGuards.events.create(),
  customZValidator("json", postEventSchema),
  async (c) => {
    try {
      const {
        name,
        type,
        timezone,
        startDate,
        endDate,
        openTime,
        categoryId,
        venueName,
        venueAddress,
        description,
        refundPolicy,
        isActive,
        isShowAttendee,
        isPublic,
        flyer,
        lineUps,
        slug,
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

      const totalTicketPrice = tickets.reduce((acc, ticket) => acc + ticket.price, 0);

      // If ticket price is greater than 0, then check if organizer is stripe onboarded
      if (totalTicketPrice > 0) {
        if (organizer && !organizer.isStripeOnboarded) {
          throw new HTTPException(StatusCodes.HTTP_403_FORBIDDEN, {
            res: c.json({
              message: "You are not onboarded on stripe, paid tickets require stripe onboarding",
            }),
          });
        }
      }

      const transformedTickets = await Promise.all(
        tickets.map(async (ticket) => ({
          ...ticket,
          password: ticket.password ? await hash(ticket.password, 10) : undefined,
          order: ticket.order || 0,
        })),
      );

      const totalTickets = tickets.reduce((acc, ticket) => acc + ticket.quantity, 0);

      const event = await EventService.create({
        name,
        type,
        timezone,
        startDate,
        endDate,
        openTime,
        categoryId,
        venueAddress,
        venueName,
        description,
        slug,
        country: organizer.country,
        currency: organizer.currency,
        refundPolicy,
        organizerId,
        flyer,
        isActive,
        isShowAttendee,
        isPublic,
        createdAt: new Date(),
        latitude,
        longitude,
        status: EventStatus.PUBLISHED,
        stats: {
          totalTicketsAmount: totalTickets,
          totalOrganizerEarnings: 0,
          totalPlatformEarnings: 0,
          totalRefundAmount: 0,
          successRate: 0,
          totalTicketsSold: 0,
        },
        lineUps:
          lineUps && lineUps?.length > 0
            ? lineUps?.map((lineUp) => ({
                ...lineUp,
                artistFlyer: lineUp.artistFlyer || "",
              }))
            : [],
        attachments,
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
        (err?.cause && err.cause.code === StatusCodes.DB_UNIQUE_VIOLATION) ||
        err?.code === StatusCodes.DB_UNIQUE_VIOLATION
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
