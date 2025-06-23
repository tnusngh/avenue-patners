import { db } from "../connection";
import { organizersTable, type UpdateOrganizer } from "../schema/organizer/organizers.db";
import logger from "@/lib/logger";
import { generateSlug } from "@/lib";
import { or, eq, sql } from "drizzle-orm";
import { type DBTransaction } from "@/db/schema";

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
   * Check if an organizer with the same name or email already exists
   * @param organizerName - The name of the organizer
   * @param organizerEmail - The email of the organizer
   * @returns The organizer object if found, otherwise null
   */
  export async function doesExist(organizerName: string, organizerEmail: string) {
    try {
      const organizer = await db
        .select()
        .from(organizersTable)
        .where(
          or(eq(organizersTable.name, organizerName), eq(organizersTable.email, organizerEmail)),
        )
        .limit(1); // Ensure only one record is fetched

      if (organizer.length > 0) {
        const existing = organizer[0];
        if (existing.name === organizerName) {
          return { exists: true, violation: "organizerName" };
        }
        if (existing.email === organizerEmail) {
          return { exists: true, violation: "organizerEmail" };
        }
      }

      return { exists: false, violation: null };
    } catch (error) {
      logger.error("Error checking if organizer exists:", {
        module: "organizer",
        action: "service:doesExist",
        error: error instanceof Error ? error.message : "Unknown error",
      });
      throw error;
    }
  }

  /**
   * Create a new organizer
   * @param organizerName - The name of the organizer
   * @param stripeAccountId - The stripe account id of the organizer
   * @param userId - The id of the user
   * @returns The organizer object
   */
  export async function create(
    organizerName: string,
    organizerEmail: string,
    stripeAccountId: string,
    userId: string,
    organizerCountry: string,
    organizerCurrency: string,
  ) {
    try {
      const organizer = await db
        .insert(organizersTable)
        .values({
          name: organizerName,
          email: organizerEmail,
          stripeAccountId: stripeAccountId,
          userId: userId,
          slug: generateSlug(organizerName),
          country: organizerCountry,
          currency: organizerCurrency,
        })
        .returning();
      logger.audit(`new organizer created: ${organizer[0].id}`, {
        module: "organizer",
        action: "service:create",
        userId: userId,
      });

      return organizer[0];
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
