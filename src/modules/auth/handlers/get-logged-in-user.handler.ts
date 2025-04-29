import factory from "@/lib/factory";
import { authMiddleware } from "@/middlewares";
import { UserService } from "@/db/services/user.service";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";

/**
 * @description This handler is used to get the logged in user's details
 *
 * @param c - The context object
 * @returns The logged in user's details
 */
export const getLoggedInUserHandler = factory.createHandlers(authMiddleware, async (c) => {
  try {
    const userId = c.get("userId");
    if (!userId) {
      throw new HTTPException(StatusCodes.HTTP_401_UNAUTHORIZED, {
        res: c.json({ message: "You must be logged in to access this resource" }),
      });
    }

    const existingUser = await UserService.getById(userId);

    if (!existingUser) {
      throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
        res: c.json({ message: "User not found" }),
      });
    }

    return c.json(
      { message: "User details", payload: UserService.serialize(existingUser) },
      StatusCodes.HTTP_200_OK,
    );
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }

    logger.error("Error getting user details", error);
    throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
      res: c.json({ message: "Error getting user details" }),
    });
  }
});
