import { and, eq, gt } from "drizzle-orm";
import logger from "../../lib/logger";
import { db } from "../connection";
import { type OTPReason, otpTable } from "../schema";

export namespace OTPService {
  export async function create(payload: { userId: string; otp: string; reason: OTPReason }) {
    try {
      // delete old otps
      await deleteByUserId(payload.userId);

      const otp = await db
        .insert(otpTable)
        .values({
          userId: payload.userId,
          otp: payload.otp,
          reason: payload.reason,
          expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        })
        .returning();

      logger.audit("OTP created", {
        module: "otp",
        action: "service:create",
        userId: payload.userId,
        otp: payload.otp,
        reason: payload.reason,
      });

      return otp;
    } catch (err) {
      logger.error("Error creating otp", {
        module: "otp",
        action: "service:create",
        error: err,
      });

      throw err;
    }
  }

  export async function getByUserId(userId: string) {
    return await db.query.otpTable.findFirst({
      where: and(eq(otpTable.userId, userId), gt(otpTable.expiresAt, new Date())),
    });
  }

  export async function deleteByUserId(userId: string) {
    return await db.delete(otpTable).where(eq(otpTable.userId, userId));
  }
}
