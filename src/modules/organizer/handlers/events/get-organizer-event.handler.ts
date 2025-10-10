import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { EventService } from "@/db/services/event.service";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";
import { EventStatus } from "@/db/schema/event/events.db";

export const getOrganizerEventHandler = factory.createHandlers(
  PermissionGuards.events.read(),
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid(),
      eventId: z.string().uuid(),
    }),
  ),
  async (c) => {
    try {
      const { eventId } = c.req.valid("param");

      const event = await EventService.getById(eventId, {
        withTickets: true,
        serialize: true,
        withLineUps: true,
        withAttachments: true,
      });

      if (!event) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: "Event not found" }),
        });
      }

      const tickets = event?.tickets?.map((ticket) => ({
        ...ticket,
        // isDeleteable: ticket.soldQuantity === 0,
        isDeleteable: true,
      }));

      return c.json(
        {
          message: "Organizer event fetched successfully",
          payload: { ...event, isDraft: event.status === EventStatus.DRAFT, tickets },
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error fetching organizer event:", {
        module: "organizer",
        action: "handler:getOrganizerEventHandler",
        error: err,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal Server Error" }),
      });
    }
  },
);
