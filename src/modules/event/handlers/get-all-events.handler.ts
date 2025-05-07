import factory from "@/lib/factory";
import { EventService } from "@/db/services/event.service";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";

export const getAllEventsHandler = factory.createHandlers(async (c) => {
  try {
    const { page = 1, limit = 10, searchQuery } = c.req.query();

    if (Number(page) < 1) {
      throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
        res: c.json({
          message: "Invalid page number",
          errors: {
            page: "Page must be greater than 0",
          },
        }),
      });
    }

    if (Number(limit) < 1) {
      throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
        res: c.json({
          message: "Invalid limit",
          errors: {
            page: "limit must be greater than 0",
          },
        }),
      });
    }

    const result = await EventService.getAll({
      page: Number(page),
      limit: Number(limit),
      searchQuery,
      withOrganizer: true,
      serialize: true,
      activeOnly: true,
      liveOnly: false,
      publicOnly: true,
    });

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
});
