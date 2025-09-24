import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares";
import { z } from "zod";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { EventTicketTransactionService } from "@/db/services/event-ticket-transaction.service";
import { REGEX_PATTERNS } from "@/constants/regex-patterns";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";

export const getOrganizerSalesHandler = factory.createHandlers(
  PermissionGuards.sales.read({ enforceOrganizerLevel: true }),
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid(),
    }),
  ),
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
      searchQuery: z.string().optional(),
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
      withQrs: z
        .string()
        .transform((val) => val === "true")
        .optional(),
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
        ])
        .optional(),
      sortOrder: z.enum(["asc", "desc"]).optional(),
    }),
  ),
  async (c) => {
    const { organizerId } = c.req.valid("param");
    try {
      const { page, limit, searchQuery, fromDate, toDate, withQrs, sortBy, sortOrder } =
        c.req.valid("query");

      const sales = await EventTicketTransactionService.getByOrganizerId(organizerId, {
        ...(page && { page }),
        ...(limit && { limit }),
        ...(searchQuery && { searchQuery }),
        ...(fromDate && { fromDate }),
        ...(toDate && { toDate }),
        ...(withQrs !== undefined && { withQrs }),
        ...(sortBy !== undefined && { sortBy }),
        ...(sortOrder !== undefined && { sortOrder }),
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
