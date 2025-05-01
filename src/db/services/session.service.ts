import { eq } from "drizzle-orm";
import { db, redis } from "../connection";
import { sessionTable } from "../schema/user/sessions.db";
import logger from "@/lib/logger";
import { JWT } from "@/lib/jwt";

export namespace SessionService {
  /**
   * Create a new session
   * @param userId - The ID of the user
   * @param metadata - The metadata of the session
   * @returns The session object
   */
  export async function create(userId: string, metadata: { userAgent?: string; ip?: string }) {
    try {
      // Delete previous session from Redis if exists and save only current session
      const previousSession = await redis.get(`session:${userId}`);
      if (previousSession) {
        await redis.del(`session:${userId}`);
        logger.audit(`Previous session deleted from Redis for user ${userId}`, {
          module: "session",
          action: "service:create",
          userId: userId,
        });
      }

      const [session] = await db
        .insert(sessionTable)
        .values({
          userId,
          refreshToken: JWT.signRefreshToken({ userId, sessionId: "" }), // We'll update this after getting the session ID
          metadata: {
            userAgent: metadata.userAgent || null,
            ip: metadata.ip || null,
          },
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days to match JWT expiry
        })
        .returning();

      // Update the refresh token with the actual session ID
      const refreshToken = JWT.signRefreshToken({ userId, sessionId: session.id });
      await db.update(sessionTable).set({ refreshToken }).where(eq(sessionTable.id, session.id));

      // Store the current session in Redis
      await redis.set(`session:${userId}`, JSON.stringify(session), {
        EX: 6 * 60 * 60, // 6 hours in seconds
      });

      logger.audit(`Session created for user ${userId}`, {
        module: "session",
        action: "service:create",
        userId: userId,
      });
      return { ...session, refreshToken };
    } catch (error) {
      logger.error("Error creating session:", {
        module: "session",
        action: "service:create",
        error: error instanceof Error ? error.message : "Unknown error",
      });
      throw error;
    }
  }

  /**
   * Get a session by its refresh token
   * @param refreshToken - The refresh token of the session
   * @returns The session object
   */
  export async function getByRefreshToken(refreshToken: string) {
    try {
      const session = await db.query.sessionTable.findFirst({
        where: eq(sessionTable.refreshToken, refreshToken),
      });

      if (!session) {
        return null;
      }

      // Check if session is expired
      if (session.expiresAt < new Date()) {
        // Only remove from Redis if it's the current session
        const currentSession = await redis.get(`session:${session.userId}`);
        if (currentSession && JSON.parse(currentSession).id === session.id) {
          await redis.del(`session:${session.userId}`);
        }
        return null;
      }

      return session;
    } catch (error) {
      logger.error("Error getting session:", {
        module: "session",
        action: "service:getByRefreshToken",
        error: error instanceof Error ? error.message : "Unknown error",
      });
      throw error;
    }
  }

  /**
   * Delete a session by its ID
   * @param sessionId - The ID of the session to delete
   */
  export async function deleteSession(sessionId: string) {
    try {
      const session = await db.query.sessionTable.findFirst({
        where: eq(sessionTable.id, sessionId),
      });

      if (!session) {
        return;
      }

      // Only remove from Redis if it's the current session
      const currentSession = await redis.get(`session:${session.userId}`);
      if (currentSession && JSON.parse(currentSession).id === sessionId) {
        await redis.del(`session:${session.userId}`);
      }

      logger.audit(`Session ${sessionId} removed from Redis cache`, {
        module: "session",
        action: "service:deleteSession",
        userId: session.userId,
      });
    } catch (error) {
      logger.error("Error deleting session from cache:", {
        module: "session",
        action: "service:deleteSession",
        error: error instanceof Error ? error.message : "Unknown error",
      });
      throw error;
    }
  }

  /**
   * Find a session by userId with Redis-first caching strategy
   * @param userId - The ID of the user
   * @returns The session object or null if not found
   */
  export async function getByUserId(userId: string) {
    try {
      // First check Redis
      const redisSession = await redis.get(`session:${userId}`);
      if (redisSession) {
        const session = JSON.parse(redisSession);
        // Verify session is not expired
        if (new Date(session.expiresAt) > new Date()) {
          return session;
        }
        // If expired, delete from Redis
        await redis.del(`session:${userId}`);
      }

      // If not in Redis or expired, check database
      const session = await db.query.sessionTable.findFirst({
        where: eq(sessionTable.userId, userId),
      });

      if (!session) {
        return null;
      }

      // Check if session is expired
      if (session.expiresAt < new Date()) {
        return null;
      }

      // Cache the valid session in Redis
      await redis.set(`session:${userId}`, JSON.stringify(session), {
        EX: 6 * 60 * 60, // 6 hours in seconds
      });

      return session;
    } catch (error) {
      logger.error("Error finding session by userId:", {
        module: "session",
        action: "service:getByUserId",
        error: error instanceof Error ? error.message : "Unknown error",
      });
      throw error;
    }
  }
}
