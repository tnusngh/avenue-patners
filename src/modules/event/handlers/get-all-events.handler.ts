import factory from "@/lib/factory";
import { EventService } from "@/db/services/event.service";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { UserSavedEventsService } from "@/db/services/users-saved-event.service";
import { getUserMiddleware } from "@/middlewares/get-user.middleware";
import { customZValidator } from "@/middlewares/validate-request.middleware";
import { z } from "zod";
import { Timezones } from "@/constants/timezones-enum";
import { REGEX_PATTERNS } from "@/constants/regex-patterns";

const getAllEventsQuerySchema = z.object({
  page: z
    .string()
    .transform((val) => parseInt(val))
    .refine((val) => val > 0, { message: "Page must be greater than 0" })
    .optional()
    .default("1"),
  limit: z
    .string()
    .transform((val) => parseInt(val))
    .refine((val) => val > 0, { message: "Limit must be greater than 0" })
    .optional()
    .default("10"),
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
  timezone: z
    .nativeEnum(Timezones, {
      message: "Please select a valid timezone",
    })
    .optional(),
  sortBy: z
    .enum(["startDate", "endDate", "name"], {
      message: "sortBy must be one of: startDate, endDate and name",
    })
    .optional()
    .default("startDate"),
  sortOrder: z
    .enum(["asc", "desc"], {
      message: "sortOrder must be either 'asc' or 'desc'",
    })
    .optional()
    .default("asc"),
  // Location-based search parameters
  lat: z
    .string()
    .transform((val) => parseFloat(val))
    .refine((val) => !isNaN(val) && val >= -90 && val <= 90, {
      message: "Latitude must be a valid number between -90 and 90",
    })
    .optional(),
  lng: z
    .string()
    .transform((val) => parseFloat(val))
    .refine((val) => !isNaN(val) && val >= -180 && val <= 180, {
      message: "Longitude must be a valid number between -180 and 180",
    })
    .optional(),
  city: z.string().optional(),
});

export const getAllEventsHandler = factory.createHandlers(
  getUserMiddleware,
  customZValidator("query", getAllEventsQuerySchema),
  async (c) => {
    try {
      const {
        page,
        limit,
        searchQuery,
        fromDate,
        toDate,
        timezone,
        sortBy,
        sortOrder,
        lat,
        lng,
        city,
      } = c.req.valid("query");
      const userId = c.var.user?.id;

      const result = await EventService.getAll({
        page,
        limit,
        searchQuery,
        serialize: true,
        activeOnly: true,
        liveOnly: true,
        publicOnly: true,
        fromDate,
        toDate,
        timezone,
        sortBy,
        sortOrder,
        latitude: lat,
        longitude: lng,
        city,
      });

      if (userId) {
        const savedEvents = await UserSavedEventsService.getSavedEventsByUserId(userId);
        const savedEventSlugs = savedEvents.map((event) => event.slug);

        result.events = result.events.map((event) => ({
          ...event,
          isSavedByUser: savedEventSlugs.includes(event.slug),
        }));
      }

      return c.json({
        message: "Events fetched successfully",
        data: result.events,
        meta: {
          pagination: result.pagination,
        },
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }
      logger.error("Error fetching events in getAllEventsHandler", {
        module: "event",
        action: "handler:getAllEventsHandler",
        error: err,
      });
      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal Server Error" }),
      });
    }
  },
);
