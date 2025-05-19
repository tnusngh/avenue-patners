import factory from "@/lib/factory";
import { EventService } from "@/db/services/event.service";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { UserSavedEventsService } from "@/db/services/users-saved-event.service";
import { getUserMiddleware } from "@/middlewares/get-user.middleware";

export const getAllEventsHandler = factory.createHandlers(getUserMiddleware, async (c) => {
  try {
    const { page = 1, limit = 10, searchQuery } = c.req.query();
    const userId = c.get("user")?.id;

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

    if (userId) {
      const savedEvents = await UserSavedEventsService.getSavedEventsByUserId(userId);
      const savedEventSlugs = savedEvents.map((event) => event.slug);

      result.events = result.events.map((event: { slug: string }) => ({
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
});
