import factory from "@/lib/factory";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { customZValidator, enforceAuthMiddleware } from "@/middlewares";
import { z } from "zod";
import { UserService } from "@/db/services/user.service";
import { UserRole } from "@/db/schema";

export const deleteUserHandler = factory.createHandlers(
  enforceAuthMiddleware,
  customZValidator(
    "json",
    z.object({
      userId: z.string().uuid(),
    }),
  ),
  async (c) => {
    try {
      const { userId } = c.req.valid("json");

      // check if same user is trying to delete
      if (userId !== c.var.user.id && c.var.user.role !== UserRole.SUPER_ADMIN) {
        throw new HTTPException(StatusCodes.HTTP_403_FORBIDDEN, {
          res: c.json({ message: "You are not authorized to delete this user" }),
        });
      }

      await UserService.deleteById(userId);

      return c.json({
        message: "User deleted successfully",
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error deleting user", {
        module: "user",
        action: "deleteUserHandler",
        error: err,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
