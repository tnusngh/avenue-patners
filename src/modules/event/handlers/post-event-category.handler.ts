import factory from "@/lib/factory";
import { authMiddleware, customZValidator } from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { postEventCategorySchema } from "@/modules/event/event.schema";
import { EventCategoryService } from "@/db/services/event-category.service";
import { DatabaseError } from "pg";

/**
 * Create new event category
 */
export const postEventCategoryHandler = factory.createHandlers(
  authMiddleware,
  customZValidator("json", postEventCategorySchema),
  async (c) => {
    try {
      const { title } = c.req.valid("json");

      await EventCategoryService.create({ title });

      return c.json(
        {
          message: "Event category created successfully",
        },
        {
          status: StatusCodes.HTTP_201_CREATED,
        },
      );
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      if (err instanceof DatabaseError && err.code === StatusCodes.DB_UNIQUE_VIOLATION) {
        throw new HTTPException(StatusCodes.HTTP_409_CONFLICT, {
          res: c.json({
            message: "Conflict in title",
            errors: {
              title: "Category with same title already exists",
            },
          }),
        });
      }

      logger.error("Error creating event category", {
        module: "event",
        action: "handler:postEventCategoryHandler",
        userId: c?.var?.user?.id,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal Server Error" }),
      });
    }
  },
);
