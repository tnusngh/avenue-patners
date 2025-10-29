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
import timezones from "@/constants/timezones";
import { isValidCoordinate } from "@/lib/geospatial";
import { type EventTicket } from "@/db/schema";

/**
 * Create a new event or publish a draft event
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
        draftEventId,
      } = c.req.valid("json");

      // check if organizerId is that id which is linked to the user
      const organizer = await OrganizerService.getById(organizerId);
      if (!organizer) {
        throw new HTTPException(StatusCodes.HTTP_403_FORBIDDEN, {
          res: c.json({ message: "You are not authorized to create this event" }),
        });
      }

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
          id: ticket.id, // Preserve the ID if it exists
          name: ticket.name,
          description: ticket.description,
          quantity: ticket.quantity,
          price: ticket.price,
          /**
           * if the date is default, use current date as start date but
           */
          startDate: ticket.isDefaultDate ? new Date() : ticket.startDate,
          // if the date is default, use end date as event end date
          endDate: ticket.isDefaultDate ? endDate : ticket.endDate,
          isDefaultDate: ticket.isDefaultDate ?? true,
          minPurchasePower: ticket.minPurchasePower || null,
          maxPurchasePower: ticket.maxPurchasePower || null,
          isActive: ticket.isActive ?? true,
          isPublic: ticket.isPublic ?? true,
          isPasswordProtected: ticket.isPasswordProtected ?? false,
          password: ticket.password ? await hash(ticket.password, 10) : undefined,
          order: ticket.order || 0,
        })),
      );

      const totalTickets = tickets.reduce((acc, ticket) => acc + ticket.quantity, 0);
      const timezoneAbbreviation = timezones.find(
        (tz) => tz.tzCode === (timezone as string),
      )?.abbreviation;

      // If draftEventId is provided, update the draft event and publish it
      if (draftEventId) {
        // Check if the draft event exists and belongs to the organizer
        const existingEvent = await EventService.getById(draftEventId, {
          withTickets: true,
          withLineUps: true,
          withAttachments: true,
        });

        if (!existingEvent || existingEvent.organizerId !== organizerId) {
          throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
            res: c.json({ message: "Draft event not found" }),
          });
        }

        if (existingEvent.status !== EventStatus.DRAFT) {
          throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
            res: c.json({ message: "Event is not in draft status" }),
          });
        }

        // Update the draft event with new data and set status to PUBLISHED
        const updateData = {
          name,
          type,
          timezone,
          timezoneAbbreviation,
          startDate,
          endDate,
          openTime,
          categoryId,
          venueAddress,
          venueName,
          description,
          slug,
          refundPolicy,
          flyer,
          isActive,
          isShowAttendee,
          isPublic,
          latitude,
          longitude,
          location,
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
                  id: lineUp.id, // Preserve the ID if it exists
                  artistName: lineUp.artistName,
                  artistSocial: lineUp.artistSocial,
                  artistFlyer: lineUp.artistFlyer,
                  performanceOrder: lineUp.performanceOrder,
                  performanceTime: lineUp.performanceTime,
                }))
              : [],
          attachments:
            attachments && attachments.length > 0
              ? attachments.map((attachment) => ({
                  id: attachment.id, // Preserve the ID if it exists
                  type: attachment.type,
                  url: attachment.url,
                  order: attachment.order,
                }))
              : [],
          tickets: transformedTickets?.map((ticket) => ({
            ...ticket,
            startDate: ticket.startDate || new Date(),
            endDate: ticket.endDate || endDate,
            minPurchasePower: ticket.minPurchasePower || null,
            maxPurchasePower: ticket.maxPurchasePower || null,
          })),
        };

        const updatedEvent = await EventService.updateById(draftEventId, updateData);

        logger.info("Draft event published successfully", {
          module: "event",
          action: "handler:postEventHandler",
          eventId: updatedEvent.id,
          userId: c.var.user.id,
          organizerId: organizerId,
        });

        return c.json(
          {
            message: "Event published successfully",
            payload: {
              event: {
                // return same event body with ids of all fields
                organizerId: updatedEvent.organizerId,
                draftEventId: updatedEvent.id,
                id: updatedEvent.id,
                name: updatedEvent.name,
                type: updatedEvent.type,
                timezone: updatedEvent.timezone,
                startDate: updatedEvent.startDate,
                endDate: updatedEvent.endDate,
                openTime: updatedEvent.openTime,
                categoryId: updatedEvent.categoryId,
                venueName: updatedEvent.venueName,
                venueAddress: updatedEvent.venueAddress,
                description: updatedEvent.description,
                refundPolicy: updatedEvent.refundPolicy,
                slug: updatedEvent.slug,
                flyer: updatedEvent.flyer,
                isShowAttendee: updatedEvent.isShowAttendee,
                isPublic: updatedEvent.isPublic,
                isActive: updatedEvent.isActive,
                latitude: updatedEvent.latitude,
                longitude: updatedEvent.longitude,
                lineUps: updatedEvent.lineUps,
                attachments: updatedEvent.attachments,
                tickets: updatedEvent?.tickets?.map((ticket: EventTicket) => ({
                  ...ticket,
                  password: undefined, // do not return password
                })),
              },
            },
          },
          StatusCodes.HTTP_200_OK,
        );
      }

      // Create new event (existing logic)
      const event = await EventService.create({
        name,
        type,
        timezone,
        timezoneAbbreviation,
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
        location,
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
                id: lineUp.id, // Preserve the ID if it exists
                artistName: lineUp.artistName,
                artistSocial: lineUp.artistSocial,
                artistFlyer: lineUp.artistFlyer || "",
                performanceOrder: lineUp.performanceOrder,
                performanceTime: lineUp.performanceTime,
              }))
            : [],
        attachments:
          attachments && attachments.length > 0
            ? attachments.map((attachment) => ({
                id: attachment.id, // Preserve the ID if it exists
                type: attachment.type,
                url: attachment.url,
                order: attachment.order,
              }))
            : [],
        tickets: transformedTickets,
      });

      logger.info("Event created successfully", {
        module: "event",
        action: "handler:postEventHandler",
        eventId: event.id,
        userId: c.var.user.id,
        organizerId: organizerId,
      });

      return c.json(
        {
          message: "Event created successfully",
          payload: {
            event: {
              // return same event body with ids of all fields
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
              tickets: event?.tickets?.map((ticket: EventTicket) => ({
                ...ticket,
                password: undefined, // do not return password
              })),
            },
          },
        },
        StatusCodes.HTTP_201_CREATED,
      );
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
