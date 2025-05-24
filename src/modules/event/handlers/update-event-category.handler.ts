import factory from "@/lib/factory";
import { enforceAuthMiddleware, customZValidator, getUserMiddleware } from "@/middlewares";
import { updateEventCategorySchema } from "@/modules/event/event.schema";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { z } from "zod";
import { EventCategoryService } from "@/db/services/event-category.service";
import { enforceUserRoleMiddleware } from "@/middlewares/enforce-user-role.middleware";
import { UserRole } from "@/db/schema/user/users.db";

export const updateEventCategoryHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceUserRoleMiddleware([UserRole.SUPER_ADMIN]),
  customZValidator(
    "param",
    z.object({
      id: z.string({ message: "id is required" }).uuid("please enter a valid id"),
    }),
  ),
  customZValidator("json", updateEventCategorySchema),
  async (c) => {
    try {
      const { id } = c.req.valid("param");
      const { title } = c.req.valid("json");

      const updatedCategory = await EventCategoryService.updateById(id, { title });

      if (!updatedCategory) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: "Event category not found",
          }),
        });
      }

      return c.json(
        {
          message: "Event category updated successfully",
        },
        {
          status: StatusCodes.HTTP_200_OK,
        },
      );
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error updating event category", {
        module: "event",
        action: "handler:updateEventCategoryHandler",
        userId: c?.var?.user?.id,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal Server Error" }),
      });
    }
  },
);
