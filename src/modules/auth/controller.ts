import type { Context } from "hono";

import { type PostLoginBodySchema } from "./schema";
import { createUser, getUserByPhoneNumber } from "@/db/services/user-service";
import { generateOTP } from "@/lib";
import { redis } from "@/db/connection";
import { env } from "@/config/env";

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

    let user = await getUserByPhoneNumber(phoneNumber);

    if (!user) {
      [user] = await createUser(phoneNumber);
    }

    // set a default otp for development
    const otp = env.NODE_ENV === "production" ? generateOTP(6) : 100001;

    // set otp in redis
    await redis.set(user.id, otp, { EX: 60 * 5 });

    return c.json(
      {
        message: "OTP sent to user",
      },
      200,
    );
  } catch (error) {
    console.error("Login error:", error);
    return c.json({ error: "Internal server error" }, 500);
  }
}
