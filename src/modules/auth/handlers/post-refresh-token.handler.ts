import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares/validate-request.middleware";
import { postRefreshTokenSchema } from "../auth.schema";
import { OrganizerService } from "@/db/services/organizer.service";
import { SessionService } from "@/db/services/session.service";
import { JWT } from "@/lib/jwt";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { UserService } from "../../../db/services/user.service";

/**
 * Refresh token handler
 *
 * @description
 * This handler refreshes the access token for a user
 *
 * @param c - The Hono context object
 * @returns JSON response with user data and tokens or error
 */
export const postRefreshTokenHandler = factory.createHandlers(
  customZValidator("json", postRefreshTokenSchema),
  async (c) => {
    try {
      const { refreshToken } = c.req.valid("json");

      const session = await SessionService.getByRefreshToken(refreshToken);

      if (!session) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({ message: "Invalid refresh token" }),
        });
      }

      // check if user is verified and active only then refresh the token
      const user = await UserService.getById(session.userId);

      if (!user || !user.isVerified) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({ message: "User is not verified or active" }),
        });
      }

      const organizers = await OrganizerService.getAllAccessibleByUserId(user.id, {
        serialize: true,
        withSocials: true,
        userRole: user.role,
      });

      logger.info(
        `User ${session.userId} has access to ${organizers.length} organizers during token refresh`,
        {
          module: "auth",
          action: "handler:postRefreshTokenHandler",
          userId: session.userId,
          organizerIds: organizers.map((org) => org.id),
        },
      );

      const accessToken = JWT.signAccessToken({
        userId: session.userId,
        sessionId: session.id,
      });

      logger.info(`User ${session.userId} refreshed token successfully`, {
        module: "auth",
        action: "handler:postRefreshTokenHandler",
        userId: session.userId,
      });

      return c.json(
        {
          message: "Refresh token refreshed successfully",
          payload: {
            user: UserService.serialize(user),
            organizers: organizers,
            accessToken,
            refreshToken: session.refreshToken,
          },
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error in postRefreshTokenHandler", {
        module: "auth",
        action: "handler:postRefreshTokenHandler",
        error: err,
      });
      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
