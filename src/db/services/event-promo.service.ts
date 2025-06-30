import { db } from "../connection";
import {
  eventPromosTable,
  eventPromosEventTicketsTable,
  type NewEventPromo,
} from "../schema/event/event_promos.db";
import { eq, and, inArray, not, sql } from "drizzle-orm";

type CreatePromo = NewEventPromo & {
  ticketIds: string[];
};

export namespace EventPromoService {
  /**
   * Create a new event promo
   * @param payload The promo data
   * @param options Optional transaction options
   * @returns The created promo
   */
  export async function createPromo(payload: CreatePromo, options?: { tx?: any }) {
    const queryBuilder = options?.tx || db;

    const [createdPromo] = await queryBuilder
      .insert(eventPromosTable)
      .values({
        organizerId: payload.organizerId,
        eventId: payload.eventId,
        code: payload.code,
        discountType: payload.discountType,
        discountValue: payload.discountValue,
        startTime: payload.startTime,
        endTime: payload.endTime,
        isActive: payload.isActive,
        maxRedeemAmount: payload.maxRedeemAmount,
      })
      .returning();

    if (payload.ticketIds.length > 0) {
      await queryBuilder.insert(eventPromosEventTicketsTable).values(
        payload.ticketIds.map((ticketId) => ({
          promoId: createdPromo.id,
          ticketId,
        })),
      );
    }

    return createdPromo;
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

  // Edit a promo (simplified - validation should be done in handler)
  export async function updatePromo(
    promoId: string,
    updates: Partial<NewEventPromo>,
    options?: { tx?: any },
  ) {
    const dbToUse = options?.tx || db;

    // Convert numeric fields to string if present
    const updatesToApply = { ...updates };
    if (updates.discountValue !== undefined)
      updatesToApply.discountValue = String(updates.discountValue) as any;
    if (updates.maxRedeemAmount !== undefined)
      updatesToApply.maxRedeemAmount = String(updates.maxRedeemAmount) as any;

    return await dbToUse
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

  // Helper function to check for existing active promos with same code/event
  export async function getActivePromosByCodeAndEvent(
    organizerId: string,
    eventId: string,
    code: string,
    excludePromoId?: string,
    options?: { tx?: any },
  ) {
    const queryBuilder = options?.tx || db;

    const whereConditions = [
      eq(eventPromosTable.organizerId, organizerId),
      eq(eventPromosTable.eventId, eventId),
      eq(eventPromosTable.code, code),
      eq(eventPromosTable.isActive, true),
    ];

    if (excludePromoId) {
      whereConditions.push(not(eq(eventPromosTable.id, excludePromoId)));
    }

    return await queryBuilder
      .select()
      .from(eventPromosTable)
      .where(and(...whereConditions));
  }

  // Helper function to get ticket IDs for multiple promos
  export async function getTicketIdsForPromos(promoIds: string[], options?: { tx?: any }) {
    const dbToUse = options?.tx || db;

    return await dbToUse
      .select()
      .from(eventPromosEventTicketsTable)
      .where(inArray(eventPromosEventTicketsTable.promoId, promoIds));
  }

  // Helper function to check if promo exists
  export async function getPromoById(promoId: string, options?: { tx?: any }) {
    const dbToUse = options?.tx || db;

    const [promo] = await dbToUse
      .select()
      .from(eventPromosTable)
      .where(eq(eventPromosTable.id, promoId));

    return promo;
  }

  // Helper function to check ticket overlap
  export function hasTicketOverlap(ticketIds: string[], existingTicketIds: Set<string>): boolean {
    return ticketIds.some((id) => existingTicketIds.has(id));
  }
}
