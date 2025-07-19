// This is to handle db logic for user

import { eq, isNull, and } from "drizzle-orm";
import { type DBTransaction, type User } from "../schema";
import { db, redis } from "../connection";
import { userTable } from "@/db/schema";
import logger from "@/lib/logger";

export namespace UserService {
  /**
   * This function will omit all user fields that are not needed for the client (frontend)
   * @param user - The user object to serialize
   * @returns The serialized user object
   */
  export function serialize(user: User) {
    return {
      id: user.id,
      email: user.email,
      phoneNumber: user.phoneNumber,
      firstName: user.firstName,
      lastName: user.lastName,
      avatarUrl: user.avatarUrl,
      isShowInAttendees: user.isShowInAttendees,
      createdAt: user.createdAt,
    };
  }

  /**
   * Get a user by their phone number
   * @param phoneNumber - The phone number of the user
   * @param options - Optional settings (excludeDeleted)
   * @returns The user object
   */
  export async function getByPhoneNumber(
    phoneNumber: string,
    options?: { excludeDeleted?: boolean },
  ) {
    try {
      const whereClause = [eq(userTable.phoneNumber, phoneNumber)];
      if (options?.excludeDeleted) {
        whereClause.push(isNull(userTable.deletedAt));
      }
      const user = await db.query.userTable.findFirst({
        where: and(...whereClause),
      });
      return user ?? null;
    } catch (error) {
      logger.error("Error getting user by phone number:", {
        module: "user",
        action: "service:getByPhoneNumber",
        error: error,
      });
      throw error;
    }
  }

  /**
   * Get a user by their email
   * @param email - The email of the user
   * @param options - Optional settings (excludeDeleted)
   * @returns The user object
   */
  export async function getByEmail(email: string, options?: { excludeDeleted?: boolean }) {
    try {
      const whereClause = [eq(userTable.email, email)];
      if (options?.excludeDeleted) {
        whereClause.push(isNull(userTable.deletedAt));
      }
      const user = await db.query.userTable.findFirst({
        where: and(...whereClause),
      });
      return user ?? null;
    } catch (error) {
      logger.error("Error getting user by email:", {
        module: "user",
        action: "service:getByEmail",
        error: error,
      });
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
      // check redis cache first
      const cacheKey = `user:${userId}`;

      try {
        const cachedUser = await redis.get(cacheKey);

        if (cachedUser) {
          return JSON.parse(cachedUser);
        }
      } catch (err) {
        logger.error("Error getting user from redis cache", {
          module: "user",
          action: "service:getById",
          error: err,
        });
      }

      const user = await db.query.userTable.findFirst({
        where: eq(userTable.id, userId),
      });

      // set user to cache
      try {
        await redis.set(cacheKey, JSON.stringify(user), { EX: 60 * 60 * 24 });
      } catch (err) {
        logger.error("Error setting user to redis cache", {
          module: "user",
          action: "service:getById",
          error: err,
        });
      }

      return user ?? null;
    } catch (error) {
      logger.error("Error getting user by id:", {
        module: "user",
        action: "service:getById",
        error: error,
      });
      throw error;
    }
  }

  /**
   * Create a new user
   * @param phoneNumber - The phone number of the user (required)
   * @param data - Optional user data including firstName, lastName, and email
   * @returns The user object
   */
  export async function create(
    phoneNumber: string,
    data?: {
      firstName?: string;
      lastName?: string;
      email?: string;
    },
  ) {
    try {
      const user = await db
        .insert(userTable)
        .values({
          phoneNumber,
          firstName: data?.firstName || null,
          lastName: data?.lastName || null,
          email: data?.email || null,
        })
        .returning();

      logger.audit(`new user created: ${user[0].id}`, {
        module: "user",
        action: "service:create",
        userId: user[0].id,
        phoneNumber: user[0].phoneNumber,
      });
      return user;
    } catch (error) {
      logger.error("Error creating user:", {
        module: "user",
        action: "service:create",
        error: error,
      });
      throw error;
    }
  }

  /**
   * Update a user by their id
   * @param userId - The id of the user
   * @param data - The data to update the user with
   * @param options - options to configure query
   */
  export async function update(
    userId: string,
    data: Partial<User>,
    options?: {
      /**
       * Transaction instance
       */
      tx?: DBTransaction;
    },
  ) {
    try {
      const queryBuilder = options?.tx ?? db;

      const [user] = await queryBuilder
        .update(userTable)
        .set(data)
        .where(eq(userTable.id, userId))
        .returning();

      logger.audit(`user updated: ${user.id}`, {
        module: "user",
        action: "service:update",
        userId: user.id,
      });

      // update cache
      const cacheKey = `user:${userId}`;
      try {
        await redis.set(cacheKey, JSON.stringify(user), { EX: 60 * 60 * 24 });
      } catch (err) {
        logger.error("Error resetting user cache", {
          module: "user",
          action: "service:update",
          error: err,
        });
      }

      return user;
    } catch (error) {
      logger.error("Error updating user:", {
        module: "user",
        action: "service:update",
        error: error,
      });
      throw error;
    }
  }
}
