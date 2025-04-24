// This is to handle db logic for user

import { eq } from "drizzle-orm";
import { type User } from "../schema";
import { db } from "../connection";
import { userTable } from "../schema/users.db";
import logger from "../../lib/logger";

/**
 * This function will omit all user fields that are not needed for the client (frontend)
 * @param user - The user object to serialize
 * @returns The serialized user object
 */
export function serializeUser(user: User) {
  return {
    email: user.email,
    phoneNumber: user.phoneNumber,
    firstName: user.firstName,
    lastName: user.lastName,
    avatarUrl: user.avatarUrl,
  };
}

/**
 * Get a user by their phone number
 * @param phoneNumber - The phone number of the user
 * @returns The user object
 */
export async function getUserByPhoneNumber(phoneNumber: string) {
  const user = await db.query.userTable.findFirst({
    where: eq(userTable.phoneNumber, phoneNumber),
  });

  return user ?? null;
}

/**
 * Get a user by their id
 * @param userId - The id of the user
 * @returns The user object
 */
export async function getUserById(userId: string) {
  const user = await db.query.userTable.findFirst({
    where: eq(userTable.id, userId),
  });

  return user ?? null;
}

/**
 * Create a new user
 * @param phoneNumber - The phone number of the user
 * @returns The user object
 */
export async function createUser(phoneNumber: string) {
  const user = await db.insert(userTable).values({ phoneNumber }).returning();
  logger.info(`new user created: ${user[0].id}`);

  return user;
}

/**
 * Update a user by their id
 * @param userId - The id of the user
 * @param data - The data to update the user with
 * @returns The user object
 */
export async function updateUserById(userId: string, data: Partial<User>) {
  const user = await db.update(userTable).set(data).where(eq(userTable.id, userId)).returning();
  logger.info(`user updated: ${user[0].id}`);

  return user;
}
