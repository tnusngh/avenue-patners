import factory from "@/lib/factory";
import { postLoginSchema } from "../auth.schema";
import { UserService } from "@/db/services/user.service";
import { env } from "@/config/env";
import { generateOTP } from "@/lib";
import OpenPhone from "@/lib/open-phone";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { customZValidator } from "../../../middlewares/validate-request.middleware";
import { HTTPException } from "hono/http-exception";
import { OTPService } from "../../../db/services/otp.service";
import { OTPReason } from "../../../db/schema";

/**
 * Handle login logic
 *
 * 1. If user doesn't exists, it will create a new user
 * 2. Sends OTP using open phone for verification
 */
export const postLoginHandler = factory.createHandlers(
  customZValidator("json", postLoginSchema),
  async (c) => {
    try {
      const { phoneNumber } = c.req.valid("json");

      let user = await UserService.getByPhoneNumber(phoneNumber);
      let isNewUser = false;
      let isRestored = false;

      if (!user) {
        [user] = await UserService.create(phoneNumber, {});
        isNewUser = true;
      }

      if (user.deletedAt) {
        isRestored = true;
        user = await UserService.update(user.id, { deletedAt: null });
      }

      // if user is not verified, set them as new user
      if (!user.isVerified) {
        isNewUser = true;
      }

      // set a default otp for development
      let otp;
      if (phoneNumber === "+18083334932") {
        otp = "100008"; // Hardcoded OTP for specific phone number
      } else {
        otp = env.NODE_ENV === "production" || env.NODE_ENV === "stage" ? generateOTP(6) : "100001";
      }

      // set otp in db
      await OTPService.create({ otp, reason: OTPReason.LOGIN, userId: user.id });

      // only send otp in production
      if (env.NODE_ENV === "production" || env.NODE_ENV === "stage") {
        const openPhone = new OpenPhone(env.OPENPHONE_FROM_NUMBER, env.OPENPHONE_USER_ID);

        await openPhone.sendTextMessage(phoneNumber, {
          content: `Your verification code for avenue is ${otp}`,
          inboxStatus: "done",
        });
      }

      logger.info(`Verification code sent to user ${user.id}`, {
        module: "auth",
        action: "handler:postLoginHandler",
        userId: user.id,
        phoneNumber: user.phoneNumber,
        isNewUser,
      });

      return c.json(
        {
          message: "Verification code sent to user",
          payload: {
            isNewUser: true,
            isRestored,
            otp: env.NODE_ENV === "stage" || env.NODE_ENV === "development" ? otp : undefined,
          },
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (err: unknown) {
      if (err instanceof HTTPException) {
        throw err;
      }

      if (err instanceof Error && "code" in err && err.code === StatusCodes.OPEN_PHONE_FAILED) {
        throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
          res: c.json({ message: "Failed to send OTP" }),
        });
      }

      logger.error("Error in postLoginHandler", {
        module: "auth",
        action: "handler:postLoginHandler",
        error: err,
      });
      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
