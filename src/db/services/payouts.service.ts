import logger from "@/lib/logger";
import { payoutsTable, type NewPayout } from "@/db/schema";
import { db } from "@/db/connection";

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
}
