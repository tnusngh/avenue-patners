import { db } from "../connection";
import {
  eventPromosTable,
  eventPromosEventTicketsTable,
  type NewEventPromo,
  type EventPromoDiscountType,
  type EventPromoStats,
} from "@/db/schema";
import { eq, and, inArray, not, isNull, sql, or, ilike, desc, asc } from "drizzle-orm";
import logger from "@/lib/logger";
import { type DBTransaction } from "@/db/schema";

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
          timesUsed: 0,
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
      searchQuery?: string;
      sortBy?: "code" | "discountValue" | "startTime" | "endTime" | "createdAt" | "timesUsed";
      sortOrder?: "asc" | "desc";
    },
  ) {
    // Build where conditions
    const whereConditions = [
      eq(eventPromosTable.eventId, eventId),
      isNull(eventPromosTable.deletedAt),
    ];

    // Add search conditions if searchQuery is provided
    if (options?.searchQuery?.trim()) {
      const searchQuery = decodeURIComponent(options.searchQuery.trim());
      whereConditions.push(or(ilike(eventPromosTable.code, `%${searchQuery}%`))!);
    }

    const whereClause = whereConditions.length > 1 ? and(...whereConditions) : whereConditions[0];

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
      with: {
        event: {
          columns: {
            timezone: true,
          },
        },
      },
      where: whereClause,
      orderBy: (() => {
        const sortBy = options?.sortBy || "createdAt";
        const sortOrder = options?.sortOrder || "desc";

        switch (sortBy) {
          case "code":
            return sortOrder === "asc" ? asc(eventPromosTable.code) : desc(eventPromosTable.code);
          case "discountValue":
            return sortOrder === "asc"
              ? asc(eventPromosTable.discountValue)
              : desc(eventPromosTable.discountValue);
          case "startTime":
            return sortOrder === "asc"
              ? asc(eventPromosTable.startTime)
              : desc(eventPromosTable.startTime);
          case "endTime":
            return sortOrder === "asc"
              ? asc(eventPromosTable.endTime)
              : desc(eventPromosTable.endTime);
          case "createdAt":
            return sortOrder === "asc"
              ? asc(eventPromosTable.createdAt)
              : desc(eventPromosTable.createdAt);
          case "timesUsed":
            return sortOrder === "asc"
              ? asc(sql`COALESCE((${eventPromosTable.stats}->>'timesUsed')::numeric, 0)`)
              : desc(sql`COALESCE((${eventPromosTable.stats}->>'timesUsed')::numeric, 0)`);
          default:
            return desc(eventPromosTable.createdAt);
        }
      })(),
    });

    return promos.map((promo) => ({
      ...promo,
      eventTimezone: promo.event?.timezone,
      totalRedeemed: promo.stats?.totalRedeemed || 0,
      timesUsed: promo.stats?.timesUsed || 0,
      stats: undefined,
      event: undefined, // Remove the event object since we only need timezone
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

  /**
   * Verify a promo code for an event and ticket IDs
   * @param eventId The ID of the event
   * @param code The promo code to verify
   * @param ticketIds Array of ticket IDs to validate against
   * @returns Verification result with promo details if valid
   */
  export async function verifyPromoCode(
    eventId: string,
    code: string,
    ticketIds: string[],
  ): Promise<{
    valid: boolean;
    reason?: string;
    invalidTickets?: string[];
    promo?: {
      id: string;
      code: string;
      discountType: EventPromoDiscountType;
      discountValue: number;
      remainingRedemptions: number;
      validUntil: Date;
    };
  }> {
    // 1. Find promo by code and event
    const promo = await getPromoByCode(eventId, code);
    if (!promo) {
      return {
        valid: false,
        reason: "Promo code not found for this event",
      };
    }

    // 2. Check if promo is active
    if (!promo.isActive) {
      return {
        valid: false,
        reason: "Promo code is currently inactive",
      };
    }

    // 3. Check if promo is within valid time window
    const now = new Date();
    if (now < promo.startTime) {
      return {
        valid: false,
        reason: "Promo code is not yet active",
      };
    }

    if (now > promo.endTime) {
      return {
        valid: false,
        reason: "Promo code has expired",
      };
    }

    // 4. Check if promo has reached maximum redemption limit
    const totalRedeemed = Number(promo.stats?.timesUsed || 0);
    const maxRedeemAmount = Number(promo.maxRedeemAmount);

    if (totalRedeemed >= maxRedeemAmount) {
      return {
        valid: false,
        reason: "Promo code redemption limit has been reached",
      };
    }

    // 5. Check if promo applies to the provided ticket IDs
    const promoTickets = await getPromoTicketIds(promo.id);
    const promoTicketIds = new Set(promoTickets.map((pt) => pt.ticketId));

    const invalidTickets = ticketIds.filter((ticketId) => !promoTicketIds.has(ticketId));

    if (invalidTickets.length > 0) {
      return {
        valid: false,
        reason: "Promo code is not valid for one or more selected tickets",
        invalidTickets,
      };
    }

    // 6. Return success with promo details
    return {
      valid: true,
      promo: {
        id: promo.id,
        code: promo.code,
        discountType: promo.discountType,
        discountValue: Number(promo.discountValue),
        remainingRedemptions: maxRedeemAmount - totalRedeemed,
        validUntil: promo.endTime,
      },
    };
  }

  /**
   * @description Atomically increment any stat value for an event promo
   * This prevents race conditions when multiple operations happen simultaneously
   *
   * @param promoId - The ID of the promo
   * @param statKey - The key of the stat to increment
   * @param incrementBy - The amount to increment by
   * @param options - Optional transaction instance
   * @returns The updated promo
   */
  export async function incrementStat(
    promoId: string,
    statKey: keyof EventPromoStats,
    incrementBy: number,
    options?: {
      tx: DBTransaction;
    },
  ) {
    try {
      const queryBuilder = options?.tx ?? db;

      const [updatedPromo] = await queryBuilder
        .update(eventPromosTable)
        .set({
          stats: sql`COALESCE(${eventPromosTable.stats}, '{}'::jsonb) || jsonb_build_object(${sql.raw(`'${statKey}'`)}, COALESCE((${eventPromosTable.stats}->>${sql.raw(`'${statKey}'`)})::numeric, 0) + ${incrementBy}::numeric)`,
          updatedAt: new Date(),
        })
        .where(eq(eventPromosTable.id, promoId))
        .returning();

      logger.audit(
        `Event promo stat incremented: ${updatedPromo.id} (${statKey} +${incrementBy})`,
        {
          module: "event",
          action: "service:incrementStat",
          organizerId: updatedPromo.organizerId,
          promoId,
          statKey,
          incrementBy,
        },
      );

      return updatedPromo;
    } catch (error) {
      logger.error("Error incrementing event promo stat:", {
        module: "event",
        action: "service:incrementStat",
        error: error,
        promoId,
        statKey,
        incrementBy,
      });
      throw error;
    }
  }

  /**
   * @description Atomically decrement any stat value for an event promo
   * This prevents race conditions and ensures the count never goes below 0
   *
   * @param promoId - The ID of the promo
   * @param statKey - The key of the stat to decrement
   * @param decrementBy - The amount to decrement by
   * @param options - Optional transaction instance
   * @returns The updated promo
   */
  export async function decrementStat(
    promoId: string,
    statKey: keyof EventPromoStats,
    decrementBy: number,
    options?: {
      tx: DBTransaction;
    },
  ) {
    try {
      const queryBuilder = options?.tx ?? db;

      const [updatedPromo] = await queryBuilder
        .update(eventPromosTable)
        .set({
          stats: sql`COALESCE(${eventPromosTable.stats}, '{}'::jsonb) || jsonb_build_object(${sql.raw(`'${statKey}'`)}, GREATEST(COALESCE((${eventPromosTable.stats}->>${sql.raw(`'${statKey}'`)})::numeric, 0) - ${decrementBy}::numeric, 0))`,
          updatedAt: new Date(),
        })
        .where(eq(eventPromosTable.id, promoId))
        .returning();

      logger.audit(
        `Event promo stat decremented: ${updatedPromo.id} (${statKey} -${decrementBy})`,
        {
          module: "event",
          action: "service:decrementStat",
          organizerId: updatedPromo.organizerId,
          promoId,
          statKey,
          decrementBy,
        },
      );

      return updatedPromo;
    } catch (error) {
      logger.error("Error decrementing event promo stat:", {
        module: "event",
        action: "service:decrementStat",
        error: error,
        promoId,
        statKey,
        decrementBy,
      });
      throw error;
    }
  }
}
