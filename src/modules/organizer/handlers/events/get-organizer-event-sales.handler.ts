import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { z } from "zod";
import { EventTicketTransactionService } from "@/db/services/event-ticket-transaction.service";
import { REGEX_PATTERNS } from "@/constants/regex-patterns";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";

export const getOrganizerEventSalesHandler = factory.createHandlers(
  PermissionGuards.events.read(),
  PermissionGuards.sales.read(),
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid(),
      eventId: z.string().uuid(),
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
      search: z.string().optional(), // for backward compatibility
      filter: z.enum(["checkedin", "all", "pending"]).optional(),
      fromDate: z
        .string()
        .regex(REGEX_PATTERNS.MM_DD_YYYY_DATE, "fromDate must be in MM-DD-YYYY format")
        .transform((val) => {
          const [month, day, year] = val.split("-");
          // Create date in UTC to avoid timezone issues
          return new Date(Date.UTC(parseInt(year), parseInt(month) - 1, parseInt(day)));
        })
        .optional(),
      toDate: z
        .string()
        .regex(REGEX_PATTERNS.MM_DD_YYYY_DATE, "toDate must be in MM-DD-YYYY format")
        .transform((val) => {
          const [month, day, year] = val.split("-");
          // Create date in UTC to avoid timezone issues
          return new Date(Date.UTC(parseInt(year), parseInt(month) - 1, parseInt(day)));
        })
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
          "checkinStatus",
        ])
        .optional(),
      sortOrder: z.enum(["asc", "desc"]).optional(),
    }),
  ),
  async (c) => {
    const { organizerId, eventId } = c.req.valid("param");
    const {
      page = 1,
      limit = 10,
      searchQuery,
      search, // for backward compatibility
      filter,
      fromDate,
      toDate,
      sortBy,
      sortOrder,
    } = c.req.valid("query");

    const searchFilter = searchQuery || search;

    try {
      const sales = await EventTicketTransactionService.getByEventId(eventId, {
        page,
        limit,
        ...(searchFilter && { searchQuery: searchFilter }),
        ...(filter && { filter }),
        fromDate,
        toDate,
        ...(sortBy !== undefined && { sortBy }),
        ...(sortOrder !== undefined && { sortOrder }),
        withUsers: true,
        withEvent: true,
        withQrs: true,
      });

      return c.json({
        message: "Organizer event sales fetched successfully",
        payload: {
          sales: sales.transactions,
          meta: {
            pagination: sales.pagination,
            checkinStats: sales.checkinStats,
            ticketStats: sales.ticketStats,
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
