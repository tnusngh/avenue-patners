import factory from "@/lib/factory";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { customZValidator } from "@/middlewares/validate-request.middleware";
import { updateEventSchema } from "../event.schema";
import {
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  getUserMiddleware,
} from "@/middlewares";
import { EventService } from "@/db/services/event.service";
import { hash } from "bcrypt";

export const updateEventHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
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

      const checkForSlug = await EventService.getBySlug(slug, { withOrganizer: true });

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

      const transformedTickets = await Promise.all(
        (tickets ?? []).map(async (ticket) => ({
          ...ticket,
          password: ticket.password ? await hash(ticket.password, 10) : undefined,
        })),
      );

      const totalTickets = transformedTickets.reduce(
        (acc, ticket) => acc + (ticket.quantity ?? 0),
        0,
      );

      const event = await EventService.updateBySlug(slug, {
        name,
        type,
        timezone,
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
        tickets: transformedTickets,
        longitude,
        latitude,
        attachments: attachments?.map((attachment) => ({
          url: attachment.attachmentUrl,
          type: attachment.attachmentType,
        })),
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

      return c.json({ message: "Event updated successfully" }, StatusCodes.HTTP_200_OK);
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
