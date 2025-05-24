import factory from "@/lib/factory";
import { customZValidator, enforceAuthMiddleware, getUserMiddleware } from "@/middlewares";
import { enforceUserRoleMiddleware } from "@/middlewares/enforce-user-role.middleware";
import { UserRole } from "@/db/schema/user/users.db";
import logger from "@/lib/logger";
import { postChangeUserRoleSchema } from "@/modules/admin/admin.schema";
import { UserService } from "@/db/services/user.service";
import StatusCodes from "@/config/status-codes";
import { HTTPException } from "hono/http-exception";

export const postChangeUserRoleHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceUserRoleMiddleware([UserRole.SUPER_ADMIN]),
  customZValidator("json", postChangeUserRoleSchema),
  async (c) => {
    try {
      const { userId, role } = c.req.valid("json");

      await UserService.update(userId, {
        role,
      });

      return c.json(
        {
          message: "User marked as super admin successfully",
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error marking user as admin", {
        module: "admin",
        action: "handler:postMarkUserAsAdminHandler",
        userId: c.var.user.id,
        error: err,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal Server Error",
        }),
      });
    }
  },
);
