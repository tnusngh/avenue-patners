import factory from "@/lib/factory";
import { enforceAuthMiddleware, customZValidator, getUserMiddleware } from "@/middlewares";
import { z } from "zod";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { EventCategoryService } from "@/db/services/event-category.service";

export const deleteEventCategoryHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  customZValidator(
    "param",
    z.object({
      id: z.string({ message: "id is required" }).uuid("Please enter a valid id"),
    }),
  ),
  async (c) => {
    try {
      const { id } = c.req.valid("param");

      const eventCategory = await EventCategoryService.deleteById(id);

      if (!eventCategory) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: "Event category not found" }),
        });
      }

      return c.json(
        {
          message: "Event category deleted successfully",
        },
        {
          status: StatusCodes.HTTP_200_OK,
        },
      );
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error deleting event category", {
        module: "event",
        action: "handler:deleteEventCategoryHandler",
        userId: c?.var?.user?.id,
        error: err,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal Server Error" }),
      });
    }
  },
);
