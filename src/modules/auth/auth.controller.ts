import type { Context } from "hono";

import type {
  PostVerifyOtpBodySchema,
  PostLoginBodySchema,
  PostRefreshTokenBodySchema,
} from "./auth.schema";
import {
  createUserService,
  getUserByPhoneNumberService,
  serializeUserService,
  updateUserByIdService,
} from "@/db/services/user.service";
import {
  createSessionService,
  findSessionByRefreshTokenService,
} from "@/db/services/session.service";
import { generateOTP } from "@/lib";
import { redis } from "@/db/connection";
import { env } from "@/config/env";
import { signAccessToken } from "@/lib/jwt";
import logger from "@/lib/logger";
import OpenPhone from "@/lib/open-phone";
import ErrorCodes from "../../config/error-codes";

/**
 * Login handler that processes phone number authentication
 *
 * @description
 * This controller handles the login process:
 * 1. Validates the request body containing a phone number
 * 2. Finds an existing user or creates a new one if not found
 * 3. Generates and sends an OTP to the user's phone number using open phone api
 *
 * @param c - The Hono context object
 * @returns  JSON response with success message or error
 */
export async function postLoginHandler(c: Context) {
  try {
    const { phoneNumber } = await c.req.json<PostLoginBodySchema>();

    let user = await getUserByPhoneNumberService(phoneNumber);

    if (!user) {
      [user] = await createUserService(phoneNumber);
    }

    // set a default otp for development
    const otp = env.NODE_ENV === "production" ? generateOTP(6) : "100001";

    // set otp in redis
    await redis.set(`otp:${user.id}`, otp, { EX: 60 * 5 });

    // only send otp in production
    if (env.NODE_ENV === "production") {
      const openPhone = new OpenPhone(env.OPENPHONE_FROM_NUMBER, env.OPENPHONE_USER_ID);

      await openPhone.sendTextMessage(phoneNumber, {
        content: `Your OTP for avenue tickets is ${otp}`,
        inboxStatus: "done",
      });
    }

    logger.info(`OTP sent to user ${user.id}`);

    return c.json(
      {
        message: "OTP sent to user",
      },
      200,
    );
  } catch (err: unknown) {
    if (err instanceof Error && "code" in err && err.code === ErrorCodes.OPEN_PHONE_FAILED) {
      return c.json({ message: "Failed to send OTP" }, 500);
    }

    logger.error("Error in postLoginHandler", err);
    return c.json({ message: "Internal server error" }, 500);
  }
}

/**
 * OTP verification handler that processes OTP verification
 *
 * @description
 * This controller handles the OTP verification process:
 * 1. Validates the request body containing phone number and OTP
 * 2. Verifies the OTP against the stored value in Redis
 * 3. Creates a new session for the user
 * 4. Generates access and refresh tokens
 *
 * @param c - The Hono context object
 * @returns  JSON response with user data and tokens or error
 */
export async function postVerifyOtpHandler(c: Context) {
  try {
    const { phoneNumber, otp } = await c.req.json<PostVerifyOtpBodySchema>();

    // Check if user exists
    const user = await getUserByPhoneNumberService(phoneNumber);

    if (!user) {
      return c.json({ message: "User not found" }, 404);
    }

    // Check if OTP is valid
    const otpFromRedis = await redis.get(`otp:${user.id}`);

    if (otpFromRedis !== otp) {
      return c.json({ message: "Invalid OTP" }, 400);
    }

    // Delete OTP from Redis
    await redis.del(`otp:${user.id}`);

    // mark user as verified
    await updateUserByIdService(user.id, { isVerified: true });

    // Create a new session for the user
    const session = await createSessionService(user.id, {
      userAgent: c.req.header("user-agent"),
      ip: c.req.header("x-forwarded-for"),
    });

    // Generate tokens
    const accessToken = signAccessToken({
      userId: user.id,
      sessionId: session.id,
    });

    logger.info(`User ${user.id} logged in successfully`);

    return c.json({
      message: "OTP verified successfully",
      payload: {
        user: serializeUserService(user),
        accessToken,
        refreshToken: session.refreshToken,
      },
    });
  } catch (err) {
    logger.error("Error in postVerifyOtpHandler", err);
    return c.json({ message: "Internal server error" }, 500);
  }
}

/**
 * Refresh token handler that processes refresh token
 *
 * @description
 * This controller handles the refresh token process:
 * 1. Validates the request body containing refresh token
 * 2. Verifies the refresh token against the stored value in Redis
 * 3. Generates a new access token
 *
 * @param c - The Hono context object
 * @returns  JSON response with user data and tokens or error
 */
export async function postRefreshTokenHandler(c: Context) {
  try {
    const { refreshToken } = await c.req.json<PostRefreshTokenBodySchema>();

    const session = await findSessionByRefreshTokenService(refreshToken);

    if (!session) {
      return c.json({ message: "Invalid refresh token" }, 400);
    }

    const accessToken = signAccessToken({
      userId: session.userId,
      sessionId: session.id,
    });

    logger.info(`User ${session.userId} refreshed token successfully`);

    return c.json({
      message: "Refresh token refreshed successfully",
      payload: {
        accessToken,
        refreshToken: session.refreshToken,
      },
    });
  } catch (err) {
    logger.error("Error in postRefreshTokenHandler", err);
    return c.json({ message: "Internal server error" }, 500);
  }
}
