import { db } from "../connection";
import {
  type NewOrganizer,
  organizersTable,
  type UpdateOrganizer,
} from "../schema/organizer/organizers.db";
import logger from "@/lib/logger";
import { generateSlug } from "@/lib";
import { eq, sql } from "drizzle-orm";
import { type DBTransaction } from "@/db/schema";
import {
  organizerRolesTable,
  organizerRolePermissionsTable,
} from "@/db/schema/organizer/organizer_roles.db";
import { organizerMembersTable } from "@/db/schema/organizer/organizer_members.db";
import { defaultRoles } from "@/constants/default-roles";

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
    },
  ) {
    return await db.query.organizersTable.findFirst({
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
            currency: true,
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

        // Seed default roles for this organizer
        const roleNameToId: Record<string, string> = {};
        
        // Batch insert all roles
        const insertedRoles = await tx
          .insert(organizerRolesTable)
          .values(
            defaultRoles.map((role) => ({
              organizerId: organizer[0].id,
              name: role.name,
              description: role.description,
              isDefault: role.isDefault,
            })),
          )
          .returning();

        // Create role name to ID mapping
        insertedRoles.forEach((insertedRole, index) => {
          roleNameToId[defaultRoles[index].name] = insertedRole.id;
        });

        // Batch insert all permissions
        const allPermissions = insertedRoles.flatMap((insertedRole, index) =>
          defaultRoles[index].permissions.map((permissionKey) => ({
            roleId: insertedRole.id,
            permissionKey,
          })),
        );

        if (allPermissions.length > 0) {
          await tx.insert(organizerRolePermissionsTable).values(allPermissions);
        }

        // Assign the user as Administrator
        const adminRoleId = roleNameToId["Administrator"];
        if (adminRoleId) {
          await tx.insert(organizerMembersTable).values({
            userId: payload.userId,
            organizerId: organizer[0].id,
            roleId: adminRoleId,
            isActive: true,
          });
        }

        return organizer[0];
      });
    } catch (error) {
      logger.error("Error creating organizer:", {
        module: "organizer",
        action: "service:create",
        error: error instanceof Error ? error.message : "Unknown error",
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
      tx: DBTransaction;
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
}
