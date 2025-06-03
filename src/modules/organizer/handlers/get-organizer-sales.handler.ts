import factory from "@/lib/factory";
import {
  customZValidator,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  getUserMiddleware,
} from "@/middlewares";
import { z } from "zod";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { EventTicketTransactionService } from "@/db/services/event-ticket-transaction.service";
import { enforceSameOrganizer } from "@/middlewares/enforce-same-organizer.middleware";

export const getOrganizerSalesHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid(),
    }),
  ),
  enforceSameOrganizer("params", "organizerId"),
  customZValidator(
    "query",
    z.object({
      page: z
        .string()
        .transform((val) => parseInt(val))
        .optional(),
      limit: z
        .string()
        .transform((val) => parseInt(val))
        .optional(),
    }),
  ),
  async (c) => {
    const { organizerId } = c.req.valid("param");
    try {
      const { page = 1, limit = 10 } = c.req.valid("query");

      const sales = await EventTicketTransactionService.getByOrganizerId(organizerId, {
        limit,
        page,
      });

      return c.json({
        message: "Organizer sales fetched successfully",
        payload: {
          sales: sales.transactions,
          meta: {
            pagination: sales.pagination,
          },
        },
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error fetching organizer sales:", {
        module: "organizer",
        action: "handler:getOrganizerSalesHandler",
        error: err,
        organizerId: organizerId,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
