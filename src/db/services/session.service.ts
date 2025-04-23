import { eq } from "drizzle-orm";
import { db, redis } from "../connection";
import { sessionTable } from "../schema/sessions";
import logger from "@/lib/logger";
import { signRefreshToken } from "@/lib/jwt";

/**
 * Create a new session
 * @param userId - The ID of the user
 * @param metadata - The metadata of the session
 * @returns The session object
 */
export async function createSession(userId: string, metadata: { userAgent?: string; ip?: string }) {
  try {
    // Delete previous session from Redis if exists and save only current session
    const previousSession = await redis.get(`session:${userId}`);
    if (previousSession) {
      await redis.del(`session:${userId}`);
      logger.info(`Previous session deleted from Redis for user ${userId}`);
    }

    const [session] = await db
      .insert(sessionTable)
      .values({
        userId,
        refreshToken: signRefreshToken({ userId, sessionId: "" }), // We'll update this after getting the session ID
        metadata: {
          userAgent: metadata.userAgent || null,
          ip: metadata.ip || null,
        },
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days to match JWT expiry
      })
      .returning();

    // Update the refresh token with the actual session ID
    const refreshToken = signRefreshToken({ userId, sessionId: session.id });
    await db.update(sessionTable).set({ refreshToken }).where(eq(sessionTable.id, session.id));

    // Store the current session in Redis
    await redis.set(`session:${userId}`, JSON.stringify(session), {
      EX: 30 * 24 * 60 * 60, // 30 days in seconds
    });

    logger.info(`Session created for user ${userId}`);
    return { ...session, refreshToken };
  } catch (error) {
    logger.error("Error creating session:", error);
    throw error;
  }
}

/**
 * Get a session by its refresh token
 * @param refreshToken - The refresh token of the session
 * @returns The session object
 */
export async function getSessionByRefreshToken(refreshToken: string) {
  try {
    const session = await db.query.sessionTable.findFirst({
      where: eq(sessionTable.refreshToken, refreshToken),
    });

    if (!session) {
      return null;
    }

    // Check if session is expired
    if (session.expiresAt < new Date()) {
      await db.delete(sessionTable).where(eq(sessionTable.id, session.id));
      // Also delete from Redis if it's the current session
      const currentSession = await redis.get(`session:${session.userId}`);
      if (currentSession && JSON.parse(currentSession).id === session.id) {
        await redis.del(`session:${session.userId}`);
      }
      return null;
    }

    return session;
  } catch (error) {
    logger.error("Error getting session:", error);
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

    // Also delete from Redis if it's the current session
    const currentSession = await redis.get(`session:${session.userId}`);
    if (currentSession && JSON.parse(currentSession).id === sessionId) {
      await redis.del(`session:${session.userId}`);
    }

    logger.info(`Session ${sessionId} deleted`);
  } catch (error) {
    logger.error("Error deleting session:", error);
    throw error;
  }
}
