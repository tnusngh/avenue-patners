import { type Organizer } from "../schema";
import { db } from "../connection";
import { organizersTable } from "../schema/user/organizers.db";
import logger from "@/lib/logger";
import { generateSlug } from "@/lib";
import { or, eq } from "drizzle-orm";

export namespace OrganizerService {
  /**
   * This function will omit all organizer fields that are not needed for the client (frontend)
   * @param organizer - The organizer object to serialize
   * @returns The serialized organizer object
   */
  export function loginSerialize(_organizer: Organizer) {
    return {
      id: _organizer.id,
      name: _organizer.organizerName,
      bio: _organizer.organizerBio,
      website: _organizer.organizerWebsite,
      email: _organizer.organizerEmail,
      phone: _organizer.organizerPhone,
      slug: _organizer.organizerSlug,
      profileImage: _organizer.organizerProfileImage,
      coverImage: _organizer.organizerCoverImage,
      isStripeOnboarded: _organizer.isStripeOnboarded,
      stripeAccountId: _organizer.stripeAccountId,
      joinedAt: _organizer.createdAt,
    };
  }

  export function eventInfoSerialize(_organizer: Organizer) {
    return {
      name: _organizer.organizerName,
      profileImage: _organizer.organizerProfileImage,
      email: _organizer.organizerEmail,
      phone: _organizer.organizerPhone,
      slug: _organizer.organizerSlug,
    };
  }

  export function infoSerialize(_organizer: Organizer) {
    return {
      name: _organizer.organizerName,
      bio: _organizer.organizerBio,
      website: _organizer.organizerWebsite,
      email: _organizer.organizerEmail,
      phone: _organizer.organizerPhone,
      slug: _organizer.organizerSlug,
      profileImage: _organizer.organizerProfileImage,
      coverImage: _organizer.organizerCoverImage,
      isStripeOnboarded: _organizer.isStripeOnboarded,
      joinedAt: _organizer.createdAt,
    };
  }

  /**
   * Get an organizer by id
   * @param id - The id of the organizer
   * @returns The organizer object
   */
  export async function getById(id: string) {
    const organizer = await db.query.organizersTable.findFirst({
      where: eq(organizersTable.id, id),
    });

    return organizer;
  }

  /**
   * Get an organizer by user id
   * @param userId - The id of the user
   * @returns The organizer object
   */
  export async function getByUserId(userId: string) {
    const organizers = await db.query.organizersTable.findMany({
      where: eq(organizersTable.userId, userId),
    });

    return organizers;
  }

  /**
   * Get an organizer by slug
   * @param slug - The slug of the organizer
   * @returns The organizer object
   */
  export async function getBySlug(slug: string) {
    const organizer = await db.query.organizersTable.findFirst({
      where: eq(organizersTable.organizerSlug, slug),
    });
    return organizer;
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
          or(
            eq(organizersTable.organizerName, organizerName),
            eq(organizersTable.organizerEmail, organizerEmail),
          ),
        )
        .limit(1); // Ensure only one record is fetched

      if (organizer.length > 0) {
        const existing = organizer[0];
        if (existing.organizerName === organizerName) {
          return { exists: true, violation: "organizerName" };
        }
        if (existing.organizerEmail === organizerEmail) {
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
  ) {
    try {
      const organizer = await db
        .insert(organizersTable)
        .values({
          organizerName: organizerName,
          organizerEmail: organizerEmail,
          stripeAccountId: stripeAccountId,
          userId: userId,
          organizerSlug: generateSlug(organizerName),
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
}
