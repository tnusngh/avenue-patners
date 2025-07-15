import factory from "@/lib/factory";
import {
  customZValidator,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  getUserMiddleware,
} from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { z } from "zod";
import { EventTicketTransactionService } from "@/db/services/event-ticket-transaction.service";
import { enforceSameOrganizer } from "@/middlewares/enforce-same-organizer.middleware";
import { REGEX_PATTERNS } from "@/constants/regex-patterns";

export const getOrganizerEventSalesHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid(),
      eventId: z.string().uuid(),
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
      fromDate: z
        .string()
        .regex(REGEX_PATTERNS.MM_DD_YYYY_DATE, "fromDate must be in MM-DD-YYYY format")
        .transform((val) => {
          const [month, day, year] = val.split("-");
          return new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
        })
        .optional(),
      toDate: z
        .string()
        .regex(REGEX_PATTERNS.MM_DD_YYYY_DATE, "toDate must be in MM-DD-YYYY format")
        .transform((val) => {
          const [month, day, year] = val.split("-");
          return new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
        })
        .optional(),
    }),
  ),
  async (c) => {
    const { organizerId, eventId } = c.req.valid("param");
    const { page = 1, limit = 10, fromDate, toDate } = c.req.valid("query");

    try {
      const sales = await EventTicketTransactionService.getByEventId(eventId, {
        page,
        limit,
        fromDate,
        toDate,
        withUsers: true,
      });

      return c.json({
        message: "Organizer event sales fetched successfully",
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

      logger.error("Error in getOrganizerEventSalesHandler:", {
        action: "handler:getOrganizerEventSales",
        module: "organizer",
        error: err,
        eventId: eventId,
        organizerId: organizerId,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
