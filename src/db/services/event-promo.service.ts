import { db } from "../connection";
import { eventPromosTable, eventPromosEventTicketsTable, type NewEventPromo } from "@/db/schema";
import { eq, and, inArray, not, isNull, sql } from "drizzle-orm";

type CreatePromo = NewEventPromo & {
  ticketIds: string[];
};

type UpdatePromo = Partial<NewEventPromo> & {
  ticketIds?: string[];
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
        stats: {
          totalRedeemed: 0,
          totalSales: 0,
          totalRevenue: 0,
        },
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

  /**
   * Get all promos for an event
   * @param eventId The ID of the event to get promos for
   */
  export async function getPromosByEventId(
    eventId: string,
    options?: {
      serialize?: boolean;
    },
  ) {
    const promos = await db.query.eventPromosTable.findMany({
      columns: options?.serialize
        ? {
            id: true,
            code: true,
            discountValue: true,
            discountType: true,
            isActive: true,
            startTime: true,
            endTime: true,
            maxRedeemAmount: true,
            stats: true,
            createdAt: true,
          }
        : undefined,
      where: and(eq(eventPromosTable.eventId, eventId), isNull(eventPromosTable.deletedAt)),
    });

    return promos.map((promo) => ({
      ...promo,
      totalRedeemed: promo.stats?.totalRedeemed || 0,
      totalSales: promo.stats?.totalSales || 0,
      totalRevenue: promo.stats?.totalRevenue || 0,
      stats: undefined,
    }));
  }

  /**
   * Update a promo
   * @param promoId The ID of the promo to update
   * @param updates The updates to apply
   * @param options Optional transaction options
   */
  export async function updatePromo(promoId: string, updates: UpdatePromo, options?: { tx?: any }) {
    const queryBuilder = options?.tx || db;

    // Separate ticketIds from other updates
    const { ticketIds, ...promoUpdates } = updates;

    // Prepare the update object
    const updateData: any = {
      ...promoUpdates,
      updatedAt: new Date(),
    };

    // Handle stats update separately to merge with existing stats
    if (promoUpdates.stats) {
      updateData.stats = sql`COALESCE(${eventPromosTable.stats}, '{}'::jsonb) || ${JSON.stringify(promoUpdates.stats)}::jsonb`;
    }

    // Update the promo
    const [updatedPromo] = await queryBuilder
      .update(eventPromosTable)
      .set(updateData)
      .where(eq(eventPromosTable.id, promoId))
      .returning();

    // Handle ticket IDs if provided
    if (ticketIds !== undefined) {
      // Delete existing ticket associations
      await queryBuilder
        .delete(eventPromosEventTicketsTable)
        .where(eq(eventPromosEventTicketsTable.promoId, promoId));

      // Insert new ticket associations
      if (ticketIds.length > 0) {
        await queryBuilder.insert(eventPromosEventTicketsTable).values(
          ticketIds.map((ticketId) => ({
            promoId,
            ticketId,
          })),
        );
      }
    }

    return updatedPromo;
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
    // First get the current promo to update stats
    const [currentPromo] = await db
      .select({ stats: eventPromosTable.stats })
      .from(eventPromosTable)
      .where(eq(eventPromosTable.id, promoId));

    if (!currentPromo) {
      throw new Error("Promo not found");
    }

    const currentStats = currentPromo.stats || { totalRedeemed: 0, totalSales: 0, totalRevenue: 0 };

    const updatedStats = {
      totalRedeemed: (currentStats.totalRedeemed || 0) + discountAmount,
      totalSales: (currentStats.totalSales || 0) + 1,
      totalRevenue: (currentStats.totalRevenue || 0) + revenue,
    };

    await db
      .update(eventPromosTable)
      .set({
        stats: updatedStats,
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
    const queryBuilder = options?.tx || db;

    return await queryBuilder
      .select()
      .from(eventPromosEventTicketsTable)
      .where(inArray(eventPromosEventTicketsTable.promoId, promoIds));
  }

  // Helper function to check if promo exists
  export async function getPromoById(promoId: string, options?: { tx?: any }) {
    const queryBuilder = options?.tx || db;

    const [promo] = await queryBuilder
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
