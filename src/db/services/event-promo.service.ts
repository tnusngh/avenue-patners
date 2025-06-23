import { db } from "../connection";
import {
  eventPromosTable,
  eventPromosEventTicketsTable,
  type NewEventPromo,
} from "../schema/event/event_promos.db";
import { eq, and, inArray, not, sql } from "drizzle-orm";

export namespace EventPromoService {
  // Create a new promo
  export async function createPromo(promo: NewEventPromo, ticketIds: string[]) {
    return await db.transaction(async (tx) => {
      // Uniqueness check: active promo with same code, event, and overlapping ticketIds
      const existingPromos = await tx
        .select()
        .from(eventPromosTable)
        .where(
          and(
            eq(eventPromosTable.organizerId, promo.organizerId),
            eq(eventPromosTable.eventId, promo.eventId),
            eq(eventPromosTable.code, promo.code),
            eq(eventPromosTable.isActive, true),
          ),
        );

      if (existingPromos.length > 0) {
        const existingPromoIds = existingPromos.map((p) => p.id);
        const existingPromoTickets = await tx
          .select()
          .from(eventPromosEventTicketsTable)
          .where(inArray(eventPromosEventTicketsTable.promoId, existingPromoIds));
        const existingTicketIds = new Set(existingPromoTickets.map((pt) => pt.ticketId));
        const overlap = ticketIds.some((id) => existingTicketIds.has(id));
        if (overlap) {
          throw new Error(
            "An active promo with this code already exists for this event and one or more of these tickets.",
          );
        }
      }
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
  export async function updatePromo(
    promoId: string,
    updates: Partial<NewEventPromo>,
    ticketIds?: string[],
  ) {
    return await db.transaction(async (tx) => {
      // Fetch the promo being updated
      const [currentPromo] = await tx
        .select()
        .from(eventPromosTable)
        .where(eq(eventPromosTable.id, promoId));
      if (!currentPromo) throw new Error("Promo not found");

      // If code, eventId, or isActive is being changed, or ticketIds are provided, check for uniqueness
      const newCode = updates.code ?? currentPromo.code;
      const newEventId = updates.eventId ?? currentPromo.eventId;
      const newIsActive = updates.isActive ?? currentPromo.isActive;
      const checkTicketIds =
        ticketIds ??
        (
          await tx
            .select()
            .from(eventPromosEventTicketsTable)
            .where(eq(eventPromosEventTicketsTable.promoId, promoId))
        ).map((pt) => pt.ticketId);

      if (newIsActive) {
        const existingPromos = await tx
          .select()
          .from(eventPromosTable)
          .where(
            and(
              eq(eventPromosTable.organizerId, currentPromo.organizerId),
              eq(eventPromosTable.eventId, newEventId),
              eq(eventPromosTable.code, newCode),
              eq(eventPromosTable.isActive, true),
              not(eq(eventPromosTable.id, promoId)),
            ),
          );
        // Remove undefined from where clause
        const filteredPromos = existingPromos.filter((p) => p.id !== promoId);
        if (filteredPromos.length > 0) {
          const existingPromoIds = filteredPromos.map((p) => p.id);
          const existingPromoTickets = await tx
            .select()
            .from(eventPromosEventTicketsTable)
            .where(inArray(eventPromosEventTicketsTable.promoId, existingPromoIds));
          const existingTicketIds = new Set(existingPromoTickets.map((pt) => pt.ticketId));
          const overlap = checkTicketIds.some((id) => existingTicketIds.has(id));
          if (overlap) {
            throw new Error(
              "An active promo with this code already exists for this event and one or more of these tickets.",
            );
          }
        }
      }
      // Convert numeric fields to string if present
      const updatesToApply = { ...updates };
      if (updates.discountValue !== undefined)
        updatesToApply.discountValue = String(updates.discountValue);
      if (updates.maxRedeemAmount !== undefined)
        updatesToApply.maxRedeemAmount = String(updates.maxRedeemAmount);
      return await tx
        .update(eventPromosTable)
        .set(updatesToApply)
        .where(eq(eventPromosTable.id, promoId))
        .returning();
    });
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

  export async function incrementPromoStats(
    promoId: string,
    { discountAmount, revenue }: { discountAmount: number; revenue: number },
  ) {
    await db
      .update(eventPromosTable)
      .set({
        totalRedeemed: sql`${eventPromosTable.totalRedeemed} + ${discountAmount}`,
        totalSales: sql`${eventPromosTable.totalSales} + 1`,
        totalRevenue: sql`${eventPromosTable.totalRevenue} + ${revenue}`,
      })
      .where(eq(eventPromosTable.id, promoId));
  }
}
