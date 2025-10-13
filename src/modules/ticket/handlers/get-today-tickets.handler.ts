import factory from "@/lib/factory";
import { customZValidator, getUserMiddleware } from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { z } from "zod";
import { Timezones } from "@/constants/timezones-enum";
import { toZonedTime, fromZonedTime } from "date-fns-tz";
import { startOfDay, endOfDay } from "date-fns";
import { EventTicketTransactionService } from "@/db/services/event-ticket-transaction.service";

export const getTodayTicketsHandler = factory.createHandlers(
  getUserMiddleware,
  customZValidator(
    "query",
    z.object({
      timezone: z.nativeEnum(Timezones, { message: "Please select a valid timezone" }),
    }),
  ),
  async (c) => {
    try {
      const { timezone } = c.req.valid("query");
      const userId = c.var.user.id;

      const now = new Date();
      const todayInTimezone = toZonedTime(now, timezone);

      const startOfDayInTimezone = startOfDay(todayInTimezone);
      const endOfDayInTimezone = endOfDay(todayInTimezone);

      const startOfDayUTC = fromZonedTime(startOfDayInTimezone, timezone);
      const endOfDayUTC = fromZonedTime(endOfDayInTimezone, timezone);

      const tickets = await EventTicketTransactionService.getByCustomerId(userId, {
        eventFromDate: startOfDayUTC,
        eventToDate: endOfDayUTC,
        withQrs: true,
      });

      return c.json({
        message: "Today tickets fetched successfully",
        payload: {
          tickets,
        },
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error fetching today tickets", {
        module: "ticket",
        action: "handler:getTodayTicketsHandler",
        error: err,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
