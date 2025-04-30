import { type Organizer } from "../schema";
import { db } from "../connection";
import { organizersTable } from "../schema/organizers.db";
import logger from "@/lib/logger";
import { generateSlug } from "@/lib";
import { or, eq } from "drizzle-orm";

export namespace OrganizerService {
  /**
   * This function will omit all organizer fields that are not needed for the client (frontend)
   * @param organizer - The organizer object to serialize
   * @returns The serialized organizer object
   */
  export function serialize(_organizer: Organizer) {}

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
    const organizer = await db.query.organizersTable.findFirst({
      where: eq(organizersTable.userId, userId),
    });

    return organizer;
  }

  /**
   * Mark an organizer as onboarded
   * @param stripeAccountId - The stripe account id of the organizer
   */
  export async function markAsOnboarded(stripeAccountId: string) {
    await db
      .update(organizersTable)
      .set({ isStripeOnboarded: true })
      .where(eq(organizersTable.stripeAccountId, stripeAccountId));
  }

  /**
   * Check if an organizer with the same name or email already exists
   * @param organizerName - The name of the organizer
   * @param organizerEmail - The email of the organizer
   * @returns The organizer object if found, otherwise null
   */
  export async function doesExist(organizerName: string, organizerEmail: string) {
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

    return organizer.length > 0 ? organizer[0] : null;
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
      logger.info(`new organizer created: ${organizer[0].id}`);

      return organizer;
    } catch (error) {
      logger.error("Error creating organizer:", error);
      throw error;
    }
  }
}
