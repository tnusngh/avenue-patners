// This is to handle db logic for user

import { eq } from "drizzle-orm";
import { type User } from "../schema";
import { db } from "../connection";
import { userTable } from "../schema/users.db";
import logger from "../../lib/logger";

export namespace UserService {
  /**
   * This function will omit all user fields that are not needed for the client (frontend)
   * @param user - The user object to serialize
   * @returns The serialized user object
   */
  export function serialize(user: User) {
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
  export async function getByPhoneNumber(phoneNumber: string) {
    try {
      const user = await db.query.userTable.findFirst({
        where: eq(userTable.phoneNumber, phoneNumber),
      });

      return user ?? null;
    } catch (error) {
      logger.error("Error getting user by phone number:", error);
      throw error;
    }
  }

  /**
   * Get a user by their id
   * @param userId - The id of the user
   * @returns The user object
   */
  export async function getById(userId: string) {
    try {
      const user = await db.query.userTable.findFirst({
        where: eq(userTable.id, userId),
      });

      return user ?? null;
    } catch (error) {
      logger.error("Error getting user by id:", error);
      throw error;
    }
  }

  /**
   * Create a new user
   * @param phoneNumber - The phone number of the user
   * @returns The user object
   */
  export async function create(phoneNumber: string) {
    try {
      const user = await db.insert(userTable).values({ phoneNumber }).returning();
      logger.info(`new user created: ${user[0].id}`);
      return user;
    } catch (error) {
      logger.error("Error creating user:", error);
      throw error;
    }
  }

  /**
   * Update a user by their id
   * @param userId - The id of the user
   * @param data - The data to update the user with
   * @returns The user object
   */
  export async function update(userId: string, data: Partial<User>) {
    try {
      const user = await db.update(userTable).set(data).where(eq(userTable.id, userId)).returning();
      logger.info(`user updated: ${user[0].id}`);

      return user;
    } catch (error) {
      logger.error("Error updating user:", error);
      throw error;
    }
  }
}
