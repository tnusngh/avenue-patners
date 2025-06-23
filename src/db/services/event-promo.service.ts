import { db } from "../connection";
import {
  eventPromosTable,
  eventPromosEventTicketsTable,
  type NewEventPromo,
} from "../schema/event/event_promos.db";
import { eq, and } from "drizzle-orm";

export namespace EventPromoService {
  // Create a new promo
  export async function createPromo(promo: NewEventPromo, ticketIds: string[]) {
    return await db.transaction(async (tx) => {
      // Convert numeric fields to string
      const promoToInsert = {
        ...promo,
        discountValue: String(promo.discountValue),
        maxRedeemAmount: String(promo.maxRedeemAmount),
      };
      const [createdPromo] = await tx.insert(eventPromosTable).values(promoToInsert).returning();
      if (ticketIds.length > 0) {
        await tx.insert(eventPromosEventTicketsTable).values(
          ticketIds.map((ticketId) => ({
            promoId: createdPromo.id,
            ticketId,
          })),
        );
      }
      return createdPromo;
    });
  }

  // List all promos for an organizer (optionally filter by event)
  export async function listPromos(organizerId: string, eventId?: string) {
    return await db
      .select()
      .from(eventPromosTable)
      .where(
        eventId
          ? and(
              eq(eventPromosTable.organizerId, organizerId),
              eq(eventPromosTable.eventId, eventId),
            )
          : eq(eventPromosTable.organizerId, organizerId),
      );
  }

  // Edit a promo
  export async function updatePromo(promoId: string, updates: Partial<NewEventPromo>) {
    // Convert numeric fields to string if present
    const updatesToApply = { ...updates };
    if (updates.discountValue !== undefined)
      updatesToApply.discountValue = String(updates.discountValue);
    if (updates.maxRedeemAmount !== undefined)
      updatesToApply.maxRedeemAmount = String(updates.maxRedeemAmount);
    return await db
      .update(eventPromosTable)
      .set(updatesToApply)
      .where(eq(eventPromosTable.id, promoId))
      .returning();
  }

  // Get promo by code (for verification)
  export async function getPromoByCode(eventId: string, code: string) {
    const [promo] = await db
      .select()
      .from(eventPromosTable)
      .where(and(eq(eventPromosTable.eventId, eventId), eq(eventPromosTable.code, code)));
    return promo;
  }

  // Get ticket IDs for a promo
  export async function getPromoTicketIds(promoId: string) {
    return await db
      .select()
      .from(eventPromosEventTicketsTable)
      .where(eq(eventPromosEventTicketsTable.promoId, promoId));
  }
}
