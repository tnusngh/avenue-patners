import factory from "@/lib/factory";
import { enforceAuthMiddleware } from "@/middlewares";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { EventCategoryService } from "@/db/services/event-category.service";
import { getUserMiddleware } from "@/middlewares/get-user.middleware";

/**
 * Get all event categories
 */
export const getAllEventCategoriesHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  async (c) => {
    try {
      const eventCategories = await EventCategoryService.getAll({
        serialize: true,
      });

      return c.json(
        {
          message: "Event categories fetched successfully",
          payload: eventCategories,
        },
        {
          status: StatusCodes.HTTP_200_OK,
        },
      );
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error getting all event categories", {
        module: "event",
        action: "handler:getAllEventCategoriesHandler",
        userId: c?.var?.user?.id,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal Server Error" }),
      });
    }
  },
);
