import type { Context } from "hono";
import { type UpdateUserSchema } from "./user.schema";
import S3 from "@/lib/s3";
import logger from "@/lib/logger";
import {
  getUserByIdService,
  serializeUserService,
  updateUserByIdService,
} from "@/db/services/user.service";

/**
 * @description This controller is used to update the user's profile
 *
 * Avatar is uploaded to s3 and the url is saved to the database
 *
 * @param c - The context object
 * @returns The updated user
 */
export async function updateUserProfileHandler(c: Context) {
  try {
    const { firstName, lastName, email, isShowInAttendees, avatar } =
      await c.req.parseBody<UpdateUserSchema>();

    // Get user from session
    const userId = c.get("userId");

    if (!userId) {
      return c.json({ message: "You must be logged in to access this resource" }, 401);
    }

    // Check if user exists
    const existingUser = await getUserByIdService(userId);

    if (!existingUser) {
      return c.json({ message: "User not found" }, 404);
    }

    let avatarUrl = existingUser.avatarUrl;

    // Upload avatar to s3
    if (avatar && avatar instanceof File) {
      const s3 = new S3();

      const { fileUrl } = await s3.uploadFile(avatar);

      if (fileUrl) avatarUrl = fileUrl;
    }

    // Update user in database
    const [user] = await updateUserByIdService(userId, {
      firstName,
      lastName,
      email,
      isShowInAttendees: isShowInAttendees === "true",
      avatarUrl,
      updatedAt: new Date(),
    });

    return c.json(
      {
        payload: serializeUserService(user),
      },
      200,
    );
  } catch (error) {
    logger.error("Error updating user profile", error);
    return c.json({ message: "Error updating user profile" }, 500);
  }
}

/**
 * @description This controller is used to get the user's details
 *
 * @param c - The context object
 * @returns The user's details
 */
export async function getUserDetailsHandler(c: Context) {
  try {
    const userId = c.get("userId");
    if (!userId) {
      return c.json({ message: "You must be logged in to access this resource" }, 401);
    }

    const existingUser = await getUserByIdService(userId);

    if (!existingUser) {
      return c.json({ message: "User not found" }, 404);
    }

    return c.json({ message: "User details", payload: serializeUserService(existingUser) });
  } catch (error) {
    logger.error("Error getting user details", error);
    return c.json({ message: "Error getting user details" }, 500);
  }
}
