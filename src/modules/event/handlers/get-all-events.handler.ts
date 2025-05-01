import factory from "@/lib/factory";
import { EventService } from "@/db/services/event.service";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";

export const getAllEventsHandler = factory.createHandlers(async (c) => {
  try {
    const { page = 1, limit = 10, searchQuery } = c.req.query();

    const result = await EventService.getAll({
      page: Number(page),
      limit: Number(limit),
      searchQuery,
      withOrganizer: true,
      serialize: true,
    });

    return c.json({
      message: "Events fetched successfully",
      data: result.events,
      meta: {
        total: result.events.length,
        page: Number(page),
        limit: Number(limit),
        totalPages: result.totalPages,
      },
    });
  } catch (err) {
    if (err instanceof HTTPException) {
      throw err;
    }
    logger.error("Error fetching events in getAllEventsHandler", {
      module: "event",
      action: "handler:getAllEventsHandler",
      error: err instanceof Error ? err.message : "Unknown error",
    });
    throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
      res: c.json({ message: "Internal Server Error" }),
    });
  }
});
