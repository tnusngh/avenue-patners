import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import { z } from "zod";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { EventService } from "@/db/services/event.service";
import { OrganizerService } from "@/db/services/organizer.service";
import { EventStatus } from "@/db/schema/event/events.db";
import timezones from "@/constants/timezones";

export const duplicateEventHandler = factory.createHandlers(
  PermissionGuards.events.create(),
  customZValidator(
    "json",
    z.object({
      eventId: z.string().uuid("Please enter a valid event ID"),
      organizerId: z.string().uuid("Please enter a valid organizer ID"),
      slug: z.string().min(3, "Slug must be at least 3 characters"),
    }),
  ),
  async (c) => {
    try {
      const { eventId, organizerId, slug } = c.req.valid("json");

      // Check if organizer exists and user has access
      const organizer = await OrganizerService.getById(organizerId);
      if (!organizer) {
        throw new HTTPException(StatusCodes.HTTP_403_FORBIDDEN, {
          res: c.json({ message: "You are not authorized to duplicate this event" }),
        });
      }

      // Fetch the original event with all related data
      const originalEvent = await EventService.getById(eventId, {
        withTickets: true,
        withLineUps: true,
        withAttachments: true,
      });

      if (!originalEvent) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: "Event not found" }),
        });
      }

      // Verify the event belongs to the organizer
      if (originalEvent.organizerId !== organizerId) {
        throw new HTTPException(StatusCodes.HTTP_403_FORBIDDEN, {
          res: c.json({ message: "You are not authorized to duplicate this event" }),
        });
      }

      // Get timezone abbreviation
      const timezoneAbbreviation = timezones.find(
        (tz) => tz.tzCode === originalEvent.timezone,
      )?.abbreviation;

      // Calculate total tickets for stats
      const totalTickets =
        originalEvent.tickets?.reduce((acc, ticket) => acc + (ticket.quantity || 0), 0) || 0;

      // Prepare the duplicated event data
      const duplicatedEventData = {
        name: `${originalEvent.name} (Duplicated)`,
        type: originalEvent.type,
        timezone: originalEvent.timezone,
        timezoneAbbreviation,
        startDate: originalEvent.startDate,
        endDate: originalEvent.endDate,
        openTime: originalEvent.openTime,
        categoryId: originalEvent.categoryId,
        venueName: originalEvent.venueName,
        venueAddress: originalEvent.venueAddress,
        description: originalEvent.description,
        slug,
        country: organizer.country,
        currency: organizer.currency,
        refundPolicy: originalEvent.refundPolicy,
        organizerId,
        flyer: originalEvent.flyer,
        isActive: originalEvent.isActive,
        isShowAttendee: originalEvent.isShowAttendee,
        isPublic: originalEvent.isPublic,
        createdAt: new Date(),
        latitude: originalEvent.latitude,
        longitude: originalEvent.longitude,
        status: EventStatus.PUBLISHED,
        stats: {
          totalTicketsAmount: totalTickets,
          totalOrganizerEarnings: 0,
          totalPlatformEarnings: 0,
          totalRefundAmount: 0,
          successRate: 0,
          totalTicketsSold: 0,
          totalCheckedIn: 0,
        },
        // Copy lineups
        lineUps:
          originalEvent.lineUps?.map((lineUp) => ({
            artistName: lineUp.artistName,
            artistSocial: lineUp.artistSocial,
            artistFlyer: lineUp.artistFlyer,
            performanceOrder: lineUp.performanceOrder,
            performanceTime: lineUp.performanceTime,
          })) || [],
        // Copy attachments
        attachments:
          originalEvent.attachments?.map((attachment) => ({
            type: attachment.type,
            url: attachment.url,
            order: attachment.order,
          })) || [],
        // Copy tickets
        tickets:
          originalEvent.tickets?.map((ticket) => ({
            name: ticket.name,
            description: ticket.description,
            quantity: ticket.quantity,
            price: ticket.price,
            startDate: ticket.startDate,
            endDate: ticket.endDate,
            minPurchasePower: ticket.minPurchasePower,
            maxPurchasePower: ticket.maxPurchasePower,
            isActive: ticket.isActive,
            isPasswordProtected: ticket.password ? true : false,
            password: ticket.password ? ticket.password : undefined,
            order: ticket.order || 0,
          })) || [],
      };

      // Create the duplicated event
      const duplicatedEvent = await EventService.create(duplicatedEventData);

      logger.info("Event duplicated successfully", {
        module: "event",
        action: "handler:duplicateEventHandler",
        originalEventId: eventId,
        duplicatedEventId: duplicatedEvent.id,
        userId: c.var.user.id,
        organizerId: organizerId,
      });

      return c.json(
        {
          message: "Event duplicated successfully",
          eventId: duplicatedEvent.id,
          slug: duplicatedEvent.slug,
        },
        StatusCodes.HTTP_201_CREATED,
      );
    } catch (err: any) {
      if (err instanceof HTTPException) {
        throw err;
      }

      // Handle unique constraint violation for slug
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

      logger.error("Error duplicating event", {
        module: "event",
        action: "handler:duplicateEventHandler",
        error: err,
      });
      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
