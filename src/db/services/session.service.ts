import { eq, and, gt } from "drizzle-orm";
import { db } from "../connection";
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
      // Allow unlimited sessions per user for multi-device support
      // No session limits - users can login on any number of devices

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
        // Delete expired session from database
        await db.delete(sessionTable).where(eq(sessionTable.id, session.id));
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

      await db.delete(sessionTable).where(eq(sessionTable.id, sessionId));

      logger.audit(`Session ${sessionId} deleted from database`, {
        module: "session",
        action: "service:deleteSession",
        userId: session.userId,
      });
    } catch (error) {
      logger.error("Error deleting session:", {
        module: "session",
        action: "service:deleteSession",
        error: error instanceof Error ? error.message : "Unknown error",
      });
      throw error;
    }
  }

  /**
   * Delete all sessions for a user
   * @param userId - The ID of the user
   */
  export async function deleteAllSessionsByUserId(userId: string) {
    try {
      await db.delete(sessionTable).where(eq(sessionTable.userId, userId));

      logger.audit(`All sessions deleted for user ${userId}`, {
        module: "session",
        action: "service:deleteAllSessionsByUserId",
        userId: userId,
      });
    } catch (error) {
      logger.error("Error deleting all sessions for user:", {
        module: "session",
        action: "service:deleteAllSessionsByUserId",
        error: error instanceof Error ? error.message : "Unknown error",
        userId: userId,
      });
      throw error;
    }
  }

  /**
   * Find a valid session by userId
   * @param userId - The ID of the user
   * @returns The session object or null if not found
   */
  export async function getByUserId(userId: string) {
    try {
      const session = await db.query.sessionTable.findFirst({
        where: and(eq(sessionTable.userId, userId), gt(sessionTable.expiresAt, new Date())),
      });

      if (!session) {
        return null;
      }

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
