import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { HTTPException } from "hono/http-exception";
import { EventService } from "@/db/services/event.service";
import { OrganizerService } from "@/db/services/organizer.service";
import { EventStatus } from "@/db/schema/event/events.db";
import { EventAttachmentType, type EventTicket } from "@/db/schema";
import { postEventDraftSchema } from "../event.schema";
import { hash } from "bcrypt";
import timezones from "../../../constants/timezones";
import { isValidCoordinate } from "@/lib/geospatial";

export const postEventDraftHandler = factory.createHandlers(
  PermissionGuards.events.create(),
  customZValidator("json", postEventDraftSchema),
  async (c) => {
    try {
      const {
        organizerId,
        draftEventId,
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
        latitude,
        longitude,
      } = c.req.valid("json");

      // Check if organizerId is valid and linked to the user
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

      // Process common data transformations
      const transformedTickets =
        tickets && tickets.length > 0
          ? await Promise.all(
              tickets?.map(async (ticket) => ({
                id: ticket.id,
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
                minPurchasePower: ticket.minPurchasePower || null,
                maxPurchasePower: ticket.maxPurchasePower || null,
                isActive: ticket.isActive ?? true,
                isPasswordProtected: ticket.isPasswordProtected ?? false,
                isPublic: ticket.isPublic ?? true,
                isDefaultDate: ticket.isDefaultDate ?? true,
                password: ticket.password ? await hash(ticket.password, 10) : undefined,
                order: ticket.order,
              })),
            )
          : [];

      const transformedLineUps =
        lineUps && lineUps.length > 0
          ? lineUps?.map((lineUp) => ({
              id: lineUp.id,
              artistName: lineUp.artistName,
              artistSocial: lineUp.artistSocial,
              artistFlyer: lineUp.artistFlyer,
              performanceOrder: lineUp.performanceOrder,
              performanceTime: lineUp.performanceTime,
            }))
          : [];

      const transformedAttachments =
        attachments && attachments.length > 0
          ? attachments?.map((attachment) => ({
              id: attachment.id,
              type: attachment.type || EventAttachmentType.IMAGE,
              url: attachment.url,
              order: attachment.order,
            }))
          : [];

      const totalTickets = tickets
        ? tickets.reduce((acc, ticket) => acc + (ticket.quantity || 0), 0)
        : 0;

      const timezoneAbbreviation = timezones.find(
        (tz) => tz.tzCode === (timezone as string),
      )?.abbreviation;

      // Provide default values for required fields when creating new draft
      const defaultValues = {
        name: name,
        slug: slug || `draft-event-${Date.now()}`,
        type: type,
        timezone: timezone,
        timezoneAbbreviation: timezoneAbbreviation,
        startDate: startDate,
        endDate: endDate,
        openTime: openTime,
        flyer: flyer,
        currency: organizer.currency,
        country: organizer.country,
      };

      // If updating existing draft event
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
            res: c.json({ message: "Draft event is not in draft status" }),
          });
        }

        // Update the draft event - only include provided fields
        const updateData = Object.fromEntries(
          Object.entries({
            ...existingEvent,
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
            slug,
            latitude,
            longitude,
            location,
            tickets: transformedTickets,
            lineUps: transformedLineUps,
            attachments: transformedAttachments,
          }).filter(([_, value]) => value !== undefined),
        );

        const updatedEvent = await EventService.updateById(draftEventId, updateData);

        logger.info("Draft event updated successfully", {
          module: "event",
          action: "handler:postEventDraftHandler",
          eventId: updatedEvent.id,
          userId: c.var.user.id,
          organizerId: organizerId,
        });

        return c.json(
          {
            message: "Draft event updated successfully",
            draftEventId: updatedEvent.id,
            event: {
              // return the same event body with ids of all fields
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
              tickets: updatedEvent.tickets.map((ticket: EventTicket) => ({
                ...ticket,
                password: undefined, // do not return password
              })),
            },
          },
          StatusCodes.HTTP_200_OK,
        );
      } else {
        // Create new draft event with default values for required fields
        const event = await EventService.create({
          ...defaultValues,
          categoryId,
          venueAddress,
          venueName,
          description,
          refundPolicy,
          organizerId,
          isActive: isActive ?? true,
          isShowAttendee: isShowAttendee ?? true,
          isPublic: isPublic ?? true,
          createdAt: new Date(),
          latitude,
          longitude,
          location,
          status: EventStatus.DRAFT,
          stats: {
            totalTicketsAmount: totalTickets,
            totalOrganizerEarnings: 0,
            totalPlatformEarnings: 0,
            totalRefundAmount: 0,
            successRate: 0,
            totalTicketsSold: 0,
          },
          lineUps: transformedLineUps,
          attachments: transformedAttachments,
          tickets: transformedTickets,
        });

        logger.info("Draft event created successfully", {
          module: "event",
          action: "handler:postEventDraftHandler",
          eventId: event.id,
          userId: c.var.user.id,
          organizerId: organizerId,
        });

        return c.json(
          {
            message: "Draft event created successfully",
            draftEventId: event.id,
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
          StatusCodes.HTTP_201_CREATED,
        );
      }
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

      logger.error("Error creating/updating event draft", {
        module: "event",
        action: "handler:postEventDraftHandler",
        error: err,
      });
      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal Server Error" }),
      });
    }
  },
);
