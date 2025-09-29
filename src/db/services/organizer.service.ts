import { db } from "../connection";
import {
  type NewOrganizer,
  organizersTable,
  type UpdateOrganizer,
  type OrganizerStats,
} from "../schema/organizer/organizers.db";
import logger from "@/lib/logger";
import { generateSlug } from "@/lib";
import { eq, sql, inArray, and, isNull, gte, lt, count } from "drizzle-orm";
import { type DBTransaction } from "@/db/schema";
import {
  organizerRolesTable,
  organizerRolePermissionsTable,
} from "@/db/schema/organizer/organizer_roles.db";
import { organizerMembersTable } from "@/db/schema/organizer/organizer_members.db";
import { eventsTable } from "@/db/schema/event/events.db";
import { defaultRoles } from "@/constants/default-roles";
import { UserRole } from "../schema/user/users.db";

export namespace OrganizerService {
  /**
   * Get an organizer by id
   * @param id - The id of the organizer
   * @param options - Extra options for this service
   * @returns The organizer object
   */
  export async function getById(
    id: string,
    options?: {
      serialize?: boolean;
      withSocials?: boolean;
      withEventStats?: boolean;
    },
  ) {
    const organizer = await db.query.organizersTable.findFirst({
      columns: options?.serialize
        ? {
            id: true,
            name: true,
            bio: true,
            website: true,
            email: true,
            phone: true,
            slug: true,
            coverImage: true,
            profileImage: true,
            isStripeOnboarded: true,
            createdAt: true,
            country: true,
            currency: true, // Always include currency
          }
        : undefined,
      with: options?.withSocials
        ? {
            socials: {
              columns: options?.serialize
                ? {
                    id: true,
                    title: true,
                    link: true,
                  }
                : undefined,
            },
          }
        : undefined,
      where: eq(organizersTable.id, id),
    });

    // If withEventStats is true, calculate event counts using SQL
    if (options?.withEventStats && organizer) {
      const now = new Date();

      const upcomingFilterClause = and(
        gte(eventsTable.endDate, now),
        eq(eventsTable.isActive, true),
      );

      const pastFilterClause = and(eq(eventsTable.isActive, true), lt(eventsTable.endDate, now));

      // Get upcoming events count
      const [{ count: upcomingEventsCount }] = await db
        .select({ count: count() })
        .from(eventsTable)
        .where(
          and(upcomingFilterClause, eq(eventsTable.organizerId, id), isNull(eventsTable.deletedAt)),
        );

      // Get past events count
      const [{ count: pastEventsCount }] = await db
        .select({ count: count() })
        .from(eventsTable)
        .where(
          and(pastFilterClause, eq(eventsTable.organizerId, id), isNull(eventsTable.deletedAt)),
        );

      return {
        ...organizer,
        eventStats: {
          upcomingCount: upcomingEventsCount,
          pastCount: pastEventsCount,
        },
      };
    }

    return organizer;
  }

  /**
   * Get an organizer by user id
   * @param userId - The id of the user
   * @param options - Extra options to configure query
   * @returns The organizer object
   */
  export async function getByUserId(
    userId: string,
    options?: {
      serialize?: boolean;
      withSocials?: boolean;
    },
  ) {
    return await db.query.organizersTable.findMany({
      where: eq(organizersTable.userId, userId),
      columns: options?.serialize
        ? {
            id: true,
            name: true,
            bio: true,
            website: true,
            email: true,
            phone: true,
            slug: true,
            profileImage: true,
            coverImage: true,
            isStripeOnboarded: true,
            createdAt: true,
            country: true,
            currency: true, // Always include currency
          }
        : undefined,
      with: {
        socials: options?.withSocials
          ? {
              columns: options?.serialize
                ? {
                    id: true,
                    title: true,
                    link: true,
                  }
                : undefined,
            }
          : undefined,
      },
    });
  }

  /**
   * Get an organizer by slug
   * @param slug - The slug of the organizer
   * @param options - Configure query
   * @returns The organizer object
   */
  export async function getBySlug(
    slug: string,
    options?: {
      serialize?: boolean;
      withSocials?: boolean;
    },
  ) {
    return await db.query.organizersTable.findFirst({
      where: eq(organizersTable.slug, slug),
      columns: options?.serialize
        ? {
            id: true,
            name: true,
            bio: true,
            website: true,
            email: true,
            phone: true,
            slug: true,
            profileImage: true,
            coverImage: true,
            isStripeOnboarded: true,
            createdAt: true,
            country: true,
            currency: true, // Always include currency
          }
        : undefined,
      with: {
        socials: options?.withSocials
          ? {
              columns: options?.serialize
                ? {
                    title: true,
                    link: true,
                  }
                : undefined,
            }
          : undefined,
      },
    });
  }

  /**
   * Get an organizer by stripe account id
   * @param stripeAccountId - The stripe account id of the organizer
   */
  export async function getByStripeAccountId(stripeAccountId: string) {
    try {
      return await db.query.organizersTable.findFirst({
        where: eq(organizersTable.stripeAccountId, stripeAccountId),
      });
    } catch (err) {
      logger.error("Error fetching organizer by stripe account id", {
        module: "organizer",
        action: "service:getByStripeAccountId",
        error: err,
      });

      throw err;
    }
  }

  /**
   * Mark an organizer as onboarded
   * @param stripeAccountId - The stripe account id of the organizer
   */
  export async function markAsOnboarded(stripeAccountId: string) {
    try {
      const updatedOrganizer = await db
        .update(organizersTable)
        .set({ isStripeOnboarded: true })
        .where(eq(organizersTable.stripeAccountId, stripeAccountId))
        .returning();

      logger.audit(`Organizer marked as onboarded: ${updatedOrganizer[0].id}`, {
        module: "organizer",
        action: "service:markAsOnboarded",
        userId: updatedOrganizer[0].userId,
      });

      return updatedOrganizer;
    } catch (error) {
      logger.error("Error marking organizer as onboarded:", {
        module: "organizer",
        action: "service:markAsOnboarded",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }

  /**
   * Create a new organizer
   * @param payload organizer data
   * @returns The organizer object
   */
  export async function create(payload: NewOrganizer) {
    try {
      return await db.transaction(async (tx) => {
        const organizer = await tx
          .insert(organizersTable)
          .values({
            name: payload.name,
            email: payload.email,
            stripeAccountId: payload.stripeAccountId,
            userId: payload.userId,
            slug: payload.slug ?? generateSlug(payload.name),
            country: payload.country,
            currency: payload.currency,
            phone: payload.phone,
            bio: payload.bio,
            website: payload.website,
            coverImage: payload.coverImage,
            profileImage: payload.profileImage,
          })
          .returning();

        logger.audit(`new organizer created: ${organizer[0].id}`, {
          module: "organizer",
          action: "service:create",
          userId: payload.userId,
        });

        // Seed default roles for this organizer, but only if they don't already exist for this organizer
        const existingRoles = await tx
          .select({ name: organizerRolesTable.name, id: organizerRolesTable.id })
          .from(organizerRolesTable)
          .where(eq(organizerRolesTable.organizerId, organizer[0].id));

        const roleNameToId: Record<string, string> = {};
        existingRoles.forEach((role) => {
          roleNameToId[role.name] = role.id;
        });

        // Only insert roles that do not exist for this organizer
        const rolesToInsert = defaultRoles.filter((role) => !roleNameToId[role.name]);
        let insertedRoles: { id: string }[] = [];
        if (rolesToInsert.length > 0) {
          insertedRoles = await tx
            .insert(organizerRolesTable)
            .values(
              rolesToInsert.map((role) => ({
                organizerId: organizer[0].id,
                name: role.name,
                description: role.description,
                isDefault: role.isDefault,
              })),
            )
            .returning();
          // Add new roles to roleNameToId
          insertedRoles.forEach((insertedRole, idx) => {
            roleNameToId[rolesToInsert[idx].name] = insertedRole.id;
          });
        }

        // Now, for all roles (existing + newly inserted), ensure permissions are seeded only if not already present
        // Get all role IDs for this organizer
        const allRoleNames = defaultRoles.map((r) => r.name);
        const allRoleIds = allRoleNames.map((name) => roleNameToId[name]).filter(Boolean);

        // Get existing permissions for these roles
        let existingPermissions: { roleId: string; permissionKey: string }[] = [];
        if (allRoleIds.length > 0) {
          existingPermissions = await tx
            .select({
              roleId: organizerRolePermissionsTable.roleId,
              permissionKey: organizerRolePermissionsTable.permissionKey,
            })
            .from(organizerRolePermissionsTable)
            .where(inArray(organizerRolePermissionsTable.roleId, allRoleIds));
        }

        // Build a Set for quick lookup
        const existingPermSet = new Set(
          existingPermissions.map((p) => `${p.roleId}:${p.permissionKey}`),
        );

        // Build all permissions to insert (skip if already exists)
        const allPermissions = allRoleNames.flatMap((roleName) => {
          const roleId = roleNameToId[roleName];
          const roleDef = defaultRoles.find((r) => r.name === roleName);
          if (!roleId || !roleDef) return [];
          return roleDef.permissions
            .filter((permissionKey) => !existingPermSet.has(`${roleId}:${permissionKey}`))
            .map((permissionKey) => ({ roleId, permissionKey }));
        });

        if (allPermissions.length > 0) {
          await tx.insert(organizerRolePermissionsTable).values(allPermissions);
        }

        // Assign the user as Administrator for this organizer only if not already assigned
        const adminRoleId = roleNameToId["Administrator"];
        if (adminRoleId) {
          // Check if this user is already an admin for this organizer
          const existingAdmin = await tx
            .select({ id: organizerMembersTable.id })
            .from(organizerMembersTable)
            .where(
              sql`${organizerMembersTable.userId} = ${payload.userId} and ${organizerMembersTable.organizerId} = ${organizer[0].id} and ${organizerMembersTable.roleId} = ${adminRoleId}`,
            );
          if (!existingAdmin.length) {
            await tx.insert(organizerMembersTable).values({
              userId: payload.userId,
              organizerId: organizer[0].id,
              roleId: adminRoleId,
              phone: payload.phone || "",
              email: payload.email || "",
              firstName: payload.name.split(" ")[0] || payload.name,
              lastName: payload.name.split(" ").slice(1).join(" ") || "",
              description: "",
              stripeAccountId: payload.stripeAccountId,
              isStripeOnboarded: payload.isStripeOnboarded || false,
              isActive: payload.isActive || true,
              country: payload.country || "",
              currency: payload.currency || "",
              totalPayoutPaidAmount: 0,
              isPayrollEnabled: false,
              lastPayoutDate: null,
              createdAt: new Date(),
              updatedAt: new Date(),
              deletedAt: null,
            });
          }
        }

        return organizer[0];
      });
    } catch (error) {
      logger.error("Error creating organizer:", {
        module: "organizer",
        action: "service:create",
        error: error,
      });
      throw error;
    }
  }

  /**
   * Updates organizer information by its ID.
   *
   * @param {string} organizerId - The unique identifier of the organizer to be updated.
   * @param {UpdateOrganizer} payload - The payload containing organizer details to update.
   * @param {Object} [options] - Optional settings for the update operation.
   * @param {DBTransaction} [options.tx] - A transaction instance to use for the database operation.
   */
  export async function updateById(
    organizerId: string,
    payload: UpdateOrganizer,
    options?: {
      /**
       * Transaction instance
       */
      tx?: DBTransaction;
      /**
       * If the slug is changed, we need to invalidate the old slug cache
       */
      oldSlug?: string;
    },
  ) {
    try {
      const queryBuilder = options?.tx ?? db;
      const [updatedOrganizer] = await queryBuilder

        .update(organizersTable)
        .set({
          userId: payload.userId,
          name: payload.name,
          stripeAccountId: payload.stripeAccountId,
          profileImage: payload.profileImage,
          coverImage: payload.coverImage,
          bio: payload.bio,
          website: payload.website,
          phone: payload.phone,
          email: payload.email,
          slug: payload.slug,
          country: payload.country,
          currency: payload.currency,
          isStripeOnboarded: payload.isStripeOnboarded,
          stats: payload.stats
            ? sql`${organizersTable.stats}::jsonb || ${JSON.stringify(payload.stats)}::jsonb`
            : undefined,
          updatedAt: new Date(),
        })
        .where(eq(organizersTable.id, organizerId))
        .returning();

      logger.audit("Organizer updated", {
        module: "organizer",
        action: "service:updateById",
        organizerId: organizerId,
        payload: payload,
      });

      return updatedOrganizer || null;
    } catch (err) {
      logger.error("Error updating organizer revenue", {
        module: "organizer",
        action: "service:updateRevenue",
        error: err,
      });

      throw err;
    }
  }

  /**
   * Get all organizers accessible to a user (both owned and as team member)
   * @param userId - The id of the user
   * @param options - Extra options to configure query
   * @returns Array of organizer objects the user has access to
   */
  export async function getAllAccessibleByUserId(
    userId: string,
    options?: {
      serialize?: boolean;
      withSocials?: boolean;
      userRole?: UserRole;
    },
  ) {
    // If user is super_admin, return all organizers with correct ownership
    if (options?.userRole === UserRole.SUPER_ADMIN) {
      const allOrganizers = await db.query.organizersTable.findMany({
        columns: options?.serialize
          ? {
              id: true,
              name: true,
              bio: true,
              website: true,
              email: true,
              phone: true,
              slug: true,
              profileImage: true,
              coverImage: true,
              isStripeOnboarded: true,
              createdAt: true,
              country: true,
              currency: true,
              stripeAccountId: true,
            }
          : undefined,
        with: {
          socials: options?.withSocials
            ? {
                columns: options?.serialize
                  ? {
                      id: true,
                      title: true,
                      link: true,
                    }
                  : undefined,
              }
            : undefined,
        },
      });

      // For super_admin, check which organizers they actually own
      const ownedOrganizerIds = new Set(
        (
          await db.query.organizersTable.findMany({
            where: eq(organizersTable.userId, userId),
            columns: { id: true },
          })
        ).map((org) => org.id),
      );

      return allOrganizers.map((org) => ({
        ...org,
        isOwner: ownedOrganizerIds.has(org.id),
      }));
    }

    // Get organizers where user is the direct owner
    const ownedOrganizers = await db.query.organizersTable.findMany({
      where: eq(organizersTable.userId, userId),
      columns: options?.serialize
        ? {
            id: true,
            name: true,
            bio: true,
            website: true,
            email: true,
            phone: true,
            slug: true,
            profileImage: true,
            coverImage: true,
            isStripeOnboarded: true,
            createdAt: true,
            country: true,
            currency: true,
            stripeAccountId: true,
          }
        : undefined,

      with: {
        socials: options?.withSocials
          ? {
              columns: options?.serialize
                ? {
                    id: true,
                    title: true,
                    link: true,
                  }
                : undefined,
            }
          : undefined,
      },
    });

    // Get organizers where user is a team member
    const memberOrganizers = await db
      .select({
        organizer: organizersTable,
      })
      .from(organizerMembersTable)
      .innerJoin(organizersTable, eq(organizerMembersTable.organizerId, organizersTable.id))
      .where(
        and(
          eq(organizerMembersTable.userId, userId),
          eq(organizerMembersTable.isTeamMember, true),
          isNull(organizerMembersTable.deletedAt),
        ),
      );

    // Get unique organizer IDs to avoid duplicates
    const ownedOrganizerIds = new Set(ownedOrganizers.map((org) => org.id));
    const uniqueMemberOrganizers = memberOrganizers
      .filter(({ organizer }) => !ownedOrganizerIds.has(organizer.id))
      .map(({ organizer }) => organizer);

    // If we need to serialize or include socials for member organizers, we need to query them properly
    let processedMemberOrganizers = uniqueMemberOrganizers;

    if ((options?.serialize || options?.withSocials) && uniqueMemberOrganizers.length > 0) {
      const memberOrganizerIds = uniqueMemberOrganizers.map((org) => org.id);

      processedMemberOrganizers = await db.query.organizersTable.findMany({
        where: inArray(organizersTable.id, memberOrganizerIds),
        columns: options?.serialize
          ? {
              id: true,
              name: true,
              bio: true,
              website: true,
              email: true,
              phone: true,
              slug: true,
              profileImage: true,
              coverImage: true,
              isStripeOnboarded: true,
              createdAt: true,
              country: true,
              currency: true,
              stripeAccountId: true,
            }
          : undefined,
        with: {
          socials: options?.withSocials
            ? {
                columns: options?.serialize
                  ? {
                      id: true,
                      title: true,
                      link: true,
                    }
                  : undefined,
              }
            : undefined,
        },
      });
    }

    // Combine and return all accessible organizers
    return [
      ...ownedOrganizers.map((org) => ({
        ...org,
        isOwner: true,
      })),
      ...processedMemberOrganizers,
    ];
  }

  export async function getAll(options?: { serialize?: boolean }) {
    try {
      return await db.query.organizersTable.findMany({
        columns: options?.serialize
          ? {
              name: true,
              bio: true,
              website: true,
              email: true,
              phone: true,
              slug: true,
              profileImage: true,
              coverImage: true,
              createdAt: true,
              updatedAt: true,
            }
          : undefined,
      });
    } catch (err) {
      logger.error("Error getting all organizers", {
        module: "organizer",
        action: "service:getAll",
        error: err,
      });

      throw err;
    }
  }

  /**
   * @description Atomically increment any stat value for an organizer
   * This prevents race conditions when multiple operations happen simultaneously
   *
   * @param organizerId - The ID of the organizer
   * @param statKey - The key of the stat to increment
   * @param incrementBy - The amount to increment by
   * @param options - Optional transaction instance
   * @returns The updated organizer
   */
  export async function incrementStat(
    organizerId: string,
    statKey: keyof OrganizerStats,
    incrementBy: number,
    options?: {
      tx: DBTransaction;
    },
  ) {
    try {
      const queryBuilder = options?.tx ?? db;

      const [updatedOrganizer] = await queryBuilder
        .update(organizersTable)
        .set({
          stats: sql`COALESCE(${organizersTable.stats}, '{}'::jsonb) || jsonb_build_object(${sql.raw(`'${statKey}'`)}, COALESCE((${organizersTable.stats}->>${sql.raw(`'${statKey}'`)})::numeric, 0) + ${incrementBy}::numeric)`,
          updatedAt: new Date(),
        })
        .where(eq(organizersTable.id, organizerId))
        .returning();

      logger.audit(
        `Organizer stat incremented: ${updatedOrganizer.id} (${statKey} +${incrementBy})`,
        {
          module: "organizer",
          action: "service:incrementStat",
          userId: updatedOrganizer.userId,
          organizerId,
          statKey,
          incrementBy,
        },
      );

      return updatedOrganizer;
    } catch (error) {
      logger.error("Error incrementing organizer stat:", {
        module: "organizer",
        action: "service:incrementStat",
        error: error,
        organizerId,
        statKey,
        incrementBy,
      });
      throw error;
    }
  }

  /**
   * @description Atomically decrement any stat value for an organizer
   * This prevents race conditions and ensures the count never goes below 0
   *
   * @param organizerId - The ID of the organizer
   * @param statKey - The key of the stat to decrement
   * @param decrementBy - The amount to decrement by
   * @param options - Optional transaction instance
   * @returns The updated organizer
   */
  export async function decrementStat(
    organizerId: string,
    statKey: keyof OrganizerStats,
    decrementBy: number,
    options?: {
      tx: DBTransaction;
    },
  ) {
    try {
      const queryBuilder = options?.tx ?? db;

      const [updatedOrganizer] = await queryBuilder
        .update(organizersTable)
        .set({
          stats: sql`COALESCE(${organizersTable.stats}, '{}'::jsonb) || jsonb_build_object(${sql.raw(`'${statKey}'`)}, GREATEST(COALESCE((${organizersTable.stats}->>${sql.raw(`'${statKey}'`)})::numeric, 0) - ${decrementBy}::numeric, 0))`,
          updatedAt: new Date(),
        })
        .where(eq(organizersTable.id, organizerId))
        .returning();

      logger.audit(
        `Organizer stat decremented: ${updatedOrganizer.id} (${statKey} -${decrementBy})`,
        {
          module: "organizer",
          action: "service:decrementStat",
          userId: updatedOrganizer.userId,
          organizerId,
          statKey,
          decrementBy,
        },
      );

      return updatedOrganizer;
    } catch (error) {
      logger.error("Error decrementing organizer stat:", {
        module: "organizer",
        action: "service:decrementStat",
        error: error,
        organizerId,
        statKey,
        decrementBy,
      });
      throw error;
    }
  }
}
