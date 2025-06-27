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
import { REGEX_PATTERNS } from "@/constants/regex-patterns";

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
    const { organizerId } = c.req.valid("param");
    try {
      const { page = 1, limit = 10, fromDate, toDate } = c.req.valid("query");

      const sales = await EventTicketTransactionService.getByOrganizerId(organizerId, {
        limit,
        page,
        fromDate,
        toDate,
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
