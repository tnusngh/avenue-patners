import factory from "@/lib/factory";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { customZValidator } from "@/middlewares/validate-request.middleware";
import { updateEventSchema } from "../event.schema";
import { PermissionGuards } from "@/middlewares";
import { EventService } from "@/db/services/event.service";
import timezones from "@/constants/timezones";
import { isValidCoordinate } from "@/lib/geospatial";
import { type EventTicket } from "@/db/schema";

export const updateEventHandler = factory.createHandlers(
  PermissionGuards.events.update(),
  customZValidator("json", updateEventSchema),
  async (c) => {
    try {
      const slug = c.req.param("slug");
      if (!slug) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({ message: "Slug is required" }),
        });
      }

      const {
        name,
        type,
        timezone,
        startDate,
        endDate,
        categoryId,
        description,
        isActive,
        isPublic,
        isShowAttendee,
        openTime,
        refundPolicy,
        venueAddress,
        venueName,
        flyer,
        slug: newSlug,
        lineUps,
        tickets,
        attachments,
        longitude,
        latitude,
      } = c.req.valid("json");

      // Convert latitude and longitude to location field
      let location: [number, number] | null = null;
      if (latitude && longitude) {
        const lat = parseFloat(latitude);
        const lng = parseFloat(longitude);

        if (isValidCoordinate(lat, lng)) {
          location = [lng, lat]; // Drizzle expects [longitude, latitude] format
        } else {
          throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
            res: c.json({ message: "Invalid latitude or longitude coordinates" }),
          });
        }
      }

      const checkForSlug = await EventService.getBySlug(slug, { withOrganizer: true });
      const timezoneAbbreviation = timezones.find(
        (tz) => tz.tzCode === (timezone as string),
      )?.abbreviation;

      if (
        checkForSlug &&
        checkForSlug.slug !== slug &&
        checkForSlug.organizer.userId !== c.var.user.id
      ) {
        throw new HTTPException(StatusCodes.HTTP_409_CONFLICT, {
          res: c.json({
            message: "Event slug already taken, please choose a different one",
            errors: {
              slug: "Event slug already taken",
            },
          }),
        });
      }

      // Get existing event with tickets to calculate total quantities correctly
      const existingEvent = await EventService.getBySlug(slug, {
        withTickets: true,
        withOrganizer: true,
      });

      // Check if any ticket has price > 0 and organizer is not onboarded on Stripe
      if (tickets && existingEvent?.organizer) {
        const hasPaidTickets = tickets.some((ticket) => ticket.price && ticket.price > 0);

        if (hasPaidTickets && !existingEvent.organizer.isStripeOnboarded) {
          throw new HTTPException(StatusCodes.HTTP_403_FORBIDDEN, {
            res: c.json({
              message: "You are not onboarded on stripe, paid tickets require stripe onboarding",
            }),
          });
        }
      }

      let totalTickets = 0;

      if (tickets && existingEvent?.tickets) {
        // Calculate total by using provided quantities for updated tickets,
        // and existing quantities for tickets not in the payload
        const existingTicketsMap = new Map(
          existingEvent?.tickets?.map((ticket) => [ticket.id, ticket.quantity]),
        );

        // Process all tickets in payload
        tickets.forEach((ticket) => {
          if (ticket.quantity !== undefined) {
            // Use the provided quantity for this ticket
            totalTickets += ticket.quantity;
          } else if (ticket.id && existingTicketsMap.has(ticket.id)) {
            // Use existing quantity for this ticket if no quantity provided
            totalTickets += existingTicketsMap.get(ticket.id)!;
          }

          // Remove this ticket from existing map as we've accounted for it
          if (ticket.id) {
            existingTicketsMap.delete(ticket.id);
          }
        });

        // Add quantities from remaining existing tickets not in payload
        existingTicketsMap.forEach((quantity) => {
          totalTickets += quantity || 0;
        });
      } else if (tickets) {
        // Fallback to original logic if no existing tickets
        totalTickets = tickets.reduce((acc, ticket) => acc + (ticket.quantity ?? 0), 0);
      } else if (existingEvent?.tickets) {
        // If no tickets in payload, use existing total
        totalTickets = existingEvent.tickets.reduce(
          (acc, ticket) => acc + (ticket.quantity || 0),
          0,
        );
      }

      const event = await EventService.updateBySlug(slug, {
        name,
        type,
        timezone,
        timezoneAbbreviation,
        startDate,
        endDate,
        categoryId,
        description,
        isActive,
        isShowAttendee,
        isPublic,
        openTime,
        refundPolicy,
        slug: newSlug,
        venueAddress,
        venueName,
        flyer,
        lineUps,
        tickets: tickets?.map((ticket) => ({
          ...ticket,
          minPurchasePower: ticket.minPurchasePower || null,
          maxPurchasePower: ticket.maxPurchasePower || null,
          /**
           * if the date is default, use current date as start date but
           */
          startDate: ticket.isDefaultDate ? new Date() : ticket.startDate,
          // if the date is default, use end date as event end date
          endDate: ticket.isDefaultDate ? endDate : ticket.endDate,
          isDefaultDate: ticket.isDefaultDate ?? true,
        })),
        location,
        attachments,
        stats: {
          totalTicketsAmount: totalTickets,
        },
        updatedAt: new Date(),
      });

      logger.info("Event updated successfully", {
        module: "event",
        action: "handler:updateEventHandler",
        eventId: event.id,
        userId: c.var.user.id,
      });

      return c.json(
        {
          message: "Event updated successfully",
          payload: {
            event: {
              organizerId: event.organizerId,
              draftEventId: event.id,
              id: event.id,
              name: event.name,
              type: event.type,
              timezone: event.timezone,
              startDate: event.startDate,
              endDate: event.endDate,
              openTime: event.openTime,
              categoryId: event.categoryId,
              venueName: event.venueName,
              venueAddress: event.venueAddress,
              description: event.description,
              refundPolicy: event.refundPolicy,
              slug: event.slug,
              flyer: event.flyer,
              isShowAttendee: event.isShowAttendee,
              isPublic: event.isPublic,
              isActive: event.isActive,
              latitude: event.latitude,
              longitude: event.longitude,
              lineUps: event.lineUps,
              attachments: event.attachments,
              tickets: (event.tickets || [])?.map((ticket: EventTicket) => ({
                ...ticket,
                password: undefined,
              })),
            },
          },
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (err: any) {
      if (err instanceof HTTPException) {
        throw err;
      }

      if (err?.code === StatusCodes.EVENT_NOT_FOUND) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: err.message }),
        });
      }

      if (err?.code === StatusCodes.PAST_END_DATE) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({ errors: { endDate: err.message }, message: "Validation errors" }),
        });
      }

      logger.error("Error updating event in updateEventHandler", {
        module: "event",
        action: "handler:updateEventHandler",
        error: err,
      });
      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal Server Error" }),
      });
    }
  },
);
