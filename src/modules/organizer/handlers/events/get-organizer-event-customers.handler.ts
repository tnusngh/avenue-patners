import { HTTPException } from "hono/http-exception";
import factory from "../../../../lib/factory";
import { customZValidator } from "../../../../middlewares";
import { PermissionGuards } from "../../../../middlewares/enforce-permission.middleware";
import StatusCodes from "../../../../config/status-codes";
import logger from "../../../../lib/logger";
import { z } from "zod";

import { EventTicketTransactionService } from "@/db/services/event-ticket-transaction.service";

export const getOrganizerEventCustomersHandler = factory.createHandlers(
  PermissionGuards.events.read({
    getEventId: (c: any) => Promise.resolve(c.req.param("eventId")),
  }),
  customZValidator(
    "param",
    z.object({
      eventId: z.string().uuid(),
    }),
  ),
  customZValidator(
    "query",
    z.object({
      sortBy: z
        .enum([
          "createdAt",
          "transactionAmount",
          "transactionNumber",
          "customerFirstName",
          "ticketName",
          "eventName",
          "status",
          "paymentMethod",
          "checkinStatus",
        ])
        .optional(),
      sortOrder: z.enum(["asc", "desc"]).optional(),
    }),
  ),
  async (c) => {
    const { eventId } = c.req.valid("param");
    const { sortBy, sortOrder } = c.req.valid("query");
    const user = c.var.user;
    try {
      const { transactions } = await EventTicketTransactionService.getByEventId(eventId, {
        withUsers: true,
        ...(sortBy !== undefined && { sortBy }),
        ...(sortOrder !== undefined && { sortOrder }),
      });

      // Return only unique customers by id
      const seen = new Set<string>();
      const customers = transactions
        .map((tx: any) => tx.customer)
        .filter((customer: any) => {
          if (!customer || !customer.id) return false;
          if (seen.has(customer.id)) return false;
          seen.add(customer.id);
          return true;
        });

      return c.json({
        message: "Organizer event customers fetched successfully",
        payload: { customers },
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error fetching organizer event customers", {
        module: "organizer",
        error: err,
        action: "handler:getOrganizerEventCustomersHandler",
        eventId,
        userId: user.id,
        sortBy,
        sortOrder,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
