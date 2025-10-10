import { db } from "../connection";
import { organizerTopupsTable, NewOrganizerTopup, OrganizerTopup, TopupStatus } from "../schema";
import { eq, desc, and, isNull } from "drizzle-orm";

export class OrganizerTopupsService {
  /**
   * Create a new topup record
   */
  static async create(data: NewOrganizerTopup): Promise<OrganizerTopup> {
    const [topup] = await db.insert(organizerTopupsTable).values(data).returning();
    return topup;
  }

  /**
   * Get a topup by ID
   */
  static async getById(id: string): Promise<OrganizerTopup | null> {
    const [topup] = await db
      .select()
      .from(organizerTopupsTable)
      .where(and(eq(organizerTopupsTable.id, id), isNull(organizerTopupsTable.deletedAt)));

    return topup || null;
  }

  /**
   * Get all topups for an organizer
   */
  static async getByOrganizerId(
    organizerId: string,
    options?: {
      limit?: number;
      offset?: number;
    },
  ): Promise<OrganizerTopup[]> {
    const query = db
      .select()
      .from(organizerTopupsTable)
      .where(
        and(
          eq(organizerTopupsTable.organizerId, organizerId),
          isNull(organizerTopupsTable.deletedAt),
        ),
      )
      .orderBy(desc(organizerTopupsTable.createdAt));

    if (options?.limit) {
      query.limit(options.limit);
    }

    if (options?.offset) {
      query.offset(options.offset);
    }

    return await query;
  }

  /**
   * Update a topup record
   */
  static async update(
    id: string,
    data: {
      status?: TopupStatus;
      stripeChargeId?: string;
      stripeTransferId?: string;
      errorMessage?: string;
    },
  ): Promise<OrganizerTopup | null> {
    const [topup] = await db
      .update(organizerTopupsTable)
      .set({
        ...data,
        updatedAt: new Date(),
      })
      .where(eq(organizerTopupsTable.id, id))
      .returning();

    return topup || null;
  }

  /**
   * Get topup statistics for an organizer
   */
  static async getStats(organizerId: string): Promise<{
    totalTopupAmount: number;
    totalTopups: number;
    successfulTopups: number;
    failedTopups: number;
  }> {
    const topups = await db
      .select()
      .from(organizerTopupsTable)
      .where(
        and(
          eq(organizerTopupsTable.organizerId, organizerId),
          isNull(organizerTopupsTable.deletedAt),
        ),
      );

    const totalTopupAmount = topups
      .filter((t) => t.status === TopupStatus.COMPLETED)
      .reduce((sum, t) => sum + t.amount, 0);

    const totalTopups = topups.length;
    const successfulTopups = topups.filter((t) => t.status === TopupStatus.COMPLETED).length;
    const failedTopups = topups.filter((t) => t.status === TopupStatus.FAILED).length;

    return {
      totalTopupAmount,
      totalTopups,
      successfulTopups,
      failedTopups,
    };
  }

  /**
   * Count total topups for an organizer
   */
  static async countByOrganizerId(organizerId: string): Promise<number> {
    const topups = await db
      .select()
      .from(organizerTopupsTable)
      .where(
        and(
          eq(organizerTopupsTable.organizerId, organizerId),
          isNull(organizerTopupsTable.deletedAt),
        ),
      );

    return topups.length;
  }
}
