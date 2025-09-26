import logger from "@/lib/logger";
import { payoutsTable, type PayoutStatus, type NewPayout } from "@/db/schema";
import { db } from "@/db/connection";
import { eq, gte, lte, and, sql } from "drizzle-orm";
import { PayoutType } from "../schema/payments/payouts.db";

export namespace PayoutsService {
  /**
   * Create a new payout in db
   * @param payload data to create payout
   */
  export async function create(payload: NewPayout) {
    try {
      const payout = await db
        .insert(payoutsTable)
        .values({
          organizerId: payload.organizerId,
          stripePayoutId: payload.stripePayoutId,
          payout_type: payload.payout_type,
          amount: payload.amount,
          currency: payload.currency,
          bankAccountLastFour: payload.bankAccountLastFour,
          stripeBankAccountId: payload.stripeBankAccountId,
          arrivedAt: payload.arrivedAt,
          createdAt: payload.createdAt,
        })
        .returning();

      logger.audit("Payout created", {
        module: "payments",
        action: "service:payouts:create",
        payout,
        organizerId: payload.organizerId,
      });
    } catch (err) {
      logger.error("Error creating payout", {
        module: "payments",
        action: "service:payouts:create",
        error: err,
      });

      throw err;
    }
  }

  export async function getByOrganizerId(
    organizerId: string,
    options?: {
      serialize?: boolean;
    },
  ) {
    try {
      return await db.query.payoutsTable.findMany({
        columns: options?.serialize
          ? {
            id: true,
            amount: true,
            currency: true,
            bankAccountLastFour: true,
            arrivedAt: true,
            createdAt: true,
          }
          : undefined,
        where: eq(payoutsTable.organizerId, organizerId),
      });
    } catch (err) {
      logger.error("Error getting payouts", {
        module: "payments",
        action: "service:payouts:getByOrganizerId",
        error: err,
        organizerId: organizerId,
      });

      throw err;
    }
  }

  /**
   * Get a payout from stripe's id
   * @param stripePayoutId stripe payout id
   */
  export async function getByStripePayoutId(stripePayoutId: string) {
    try {
      return await db.query.payoutsTable.findFirst({
        where: eq(payoutsTable.stripePayoutId, stripePayoutId),
      });
    } catch (err) {
      logger.error("Error getting payouts", {
        module: "payments",
        action: "service:payouts:getByStripePayoutId",
        error: err,
        stripePayoutId,
      });

      throw err;
    }
  }

  /**
   * Update payout status by stripePayoutId
   * @param stripePayoutId Stripe payout id
   * @param status new status to set
   */
  export async function updatePayoutStatus(
    stripePayoutId: string,
    status: PayoutStatus,
  ) {
    try {
      const updated = await db
        .update(payoutsTable)
        .set({ status })
        .where(eq(payoutsTable.stripePayoutId, stripePayoutId))
        .returning();

      if (updated.length === 0) {
        logger.warn("Payout not found for status update", {
          module: "payments",
          action: "service:payouts:updateStatus",
          stripePayoutId,
          status,
        });
        return null;
      }

      logger.audit("Payout status updated", {
        module: "payments",
        action: "service:payouts:updateStatus",
        stripePayoutId,
        status,
      });

      return updated[0];
    } catch (err) {
      logger.error("Error updating payout status", {
        module: "payments",
        action: "service:payouts:updateStatus",
        error: err,
        stripePayoutId,
        status,
      });
      throw err;
    }
  }

  /**
   * Get total instant payouts per day for organizers and platform level
   * @param date Date object (any time during the target day)
   */
  export async function getDailyInstantPayouts(date: Date, organizerId?: string) {
    try {
      const startOfDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 0, 0, 0, 0));
      const endOfDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 23, 59, 59, 999));

      // --- Organizer-level total ---
      let organizerTotal = 0;
      if (organizerId) {
        const result = await db
          .select({
            totalInstant: sql<number>`SUM(${payoutsTable.amount})`.as("totalInstant"),
          })
          .from(payoutsTable)
          .where(
            and(
              eq(payoutsTable.payout_type, PayoutType.INSTANT),
              eq(payoutsTable.organizerId, organizerId),
              gte(payoutsTable.createdAt, startOfDay),
              lte(payoutsTable.createdAt, endOfDay)
            )
          );

        organizerTotal = Number(result[0]?.totalInstant ?? 0);
      }

      // --- Platform-level total ---
      const platformResult = await db
        .select({
          totalInstant: sql<number>`SUM(${payoutsTable.amount})`.as("totalInstant"),
        })
        .from(payoutsTable)
        .where(
          and(
            eq(payoutsTable.payout_type, PayoutType.INSTANT),
            gte(payoutsTable.createdAt, startOfDay),
            lte(payoutsTable.createdAt, endOfDay)
          )
        );

      const platformTotal = Number(platformResult[0]?.totalInstant ?? 0);

      return {
        date: startOfDay,
        organizerTotal,
        platformTotal,
      };
    } catch (err) {
      logger.error("Error calculating daily instant payouts", {
        module: "payments",
        action: "service:payouts:getDailyInstantPayouts",
        error: err,
        organizerId,
      });
      throw err;
    }
  }
}
