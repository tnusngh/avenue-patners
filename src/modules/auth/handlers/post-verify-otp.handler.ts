import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares/validate-request.middleware";
import { postVerifyOtpSchema } from "../auth.schema";
import { UserService } from "@/db/services/user.service";
import { OrganizerService } from "@/db/services/organizer.service";
import { SessionService } from "@/db/services/session.service";
import { JWT } from "@/lib/jwt";
import logger from "@/lib/logger";
import StatusCodes from "../../../config/status-codes";
import { HTTPException } from "hono/http-exception";
import { OTPService } from "../../../db/services/otp.service";

/**
 * Verify OTP handler
 *
 * @description
 * This handler verifies the OTP for a user and creates a new session for them
 *
 * @param c - The Hono context object
 * @returns JSON response with user data and tokens or error
 */
export const postVerifyOtpHandler = factory.createHandlers(
  customZValidator("json", postVerifyOtpSchema),
  async (c) => {
    try {
      const { phoneNumber, otp } = c.req.valid("json");

      // Check if user exists
      const user = await UserService.getByPhoneNumber(phoneNumber);

      if (!user) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: "User not found" }),
        });
      }

      const organizers = await OrganizerService.getAllAccessibleByUserId(user.id, {
        withSocials: true,
        serialize: true,
        userRole: user.role,
      });

      logger.info(`User ${user.id} has access to ${organizers.length} organizers`, {
        module: "auth",
        action: "handler:postVerifyOtpHandler",
        userId: user.id,
        organizerIds: organizers.map((org) => org.id),
      });

      // Check if OTP is valid
      const otpFromDB = await OTPService.getByUserId(user.id);

      if (otpFromDB?.otp !== otp) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({ message: "Invalid OTP" }),
        });
      }

      // Delete OTP from DB
      await OTPService.deleteByUserId(user.id);

      // mark user as verified
      await UserService.update(user.id, { isVerified: true });

      // Create a new session for the user
      const session = await SessionService.create(user.id, {
        userAgent: c.req.header("user-agent"),
        ip: c.req.header("x-forwarded-for"),
      });

      // Generate tokens
      const accessToken = JWT.signAccessToken({
        userId: user.id,
        sessionId: session.id,
      });

      logger.info(`User ${user.id} logged in successfully`, {
        module: "auth",
        action: "handler:postVerifyOtpHandler",
        userId: user.id,
      });

      return c.json(
        {
          message: "OTP verified successfully",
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

      logger.error("Error in postVerifyOtpHandler", {
        module: "auth",
        action: "handler:postVerifyOtpHandler",
        error: err,
      });
      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
