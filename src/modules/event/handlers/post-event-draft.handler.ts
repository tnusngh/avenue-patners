import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { HTTPException } from "hono/http-exception";
import { EventService } from "@/db/services/event.service";
import { OrganizerService } from "@/db/services/organizer.service";
import { EventStatus } from "@/db/schema/event/events.db";
import { EventAttachmentType } from "@/db/schema";
import { postEventDraftSchema } from "../event.schema";
import { hash } from "bcrypt";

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

      // Process common data transformations
      const transformedTickets =
        tickets && tickets.length > 0
          ? await Promise.all(
              tickets.map(async (ticket) => ({
                name: ticket.name || "",
                description: ticket.description || "",
                quantity: ticket.quantity || 0,
                price: ticket.price || 0,
                startDate: ticket.startDate || new Date(),
                endDate: ticket.endDate || new Date(),
                minPurchasePower: ticket.minPurchasePower || 1,
                maxPurchasePower: ticket.maxPurchasePower || 1,
                isActive: ticket.isActive ?? true,
                password: ticket.password ? await hash(ticket.password, 10) : undefined,
                order: ticket.order || 0,
              })),
            )
          : [];

      const transformedLineUps =
        lineUps && lineUps.length > 0
          ? lineUps.map((lineUp) => ({
              artistName: lineUp.artistName || "",
              artistSocial: lineUp.artistSocial || "",
              artistFlyer: lineUp.artistFlyer || "",
              performanceOrder: lineUp.performanceOrder || 1,
              performanceTime: lineUp.performanceTime || "",
            }))
          : [];

      const transformedAttachments =
        attachments && attachments.length > 0
          ? attachments.map((attachment) => ({
              type: attachment.type || EventAttachmentType.IMAGE,
              url: attachment.url || "",
              order: attachment.order || 0,
            }))
          : [];

      const totalTickets = tickets
        ? tickets.reduce((acc, ticket) => acc + (ticket.quantity || 0), 0)
        : 0;

      // Provide default values for required fields when creating new draft
      const defaultValues = {
        name: name || "Untitled Event",
        slug: slug || `draft-event-${Date.now()}`,
        type: type || ("ticketed" as any),
        timezone: timezone || "UTC",
        startDate: startDate || new Date(),
        endDate: endDate || new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours from now
        openTime: openTime || "00:00",
        flyer: flyer || "",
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

        // Update the draft event - only include provided fields
        const updateData = Object.fromEntries(
          Object.entries({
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
