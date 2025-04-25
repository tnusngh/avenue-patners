import { type Organizer } from "../schema";
import { db } from "../connection";
import { organizers } from "../schema/organizers.db";
import logger from "../../lib/logger";

/**
 * This function will omit all organizer fields that are not needed for the client (frontend)
 * @param organizer - The organizer object to serialize
 * @returns The serialized organizer object
 */
export function serializeOrganizer(organizer: Organizer) {}

/**
 * Create a new organizer
 * @param organizerName - The name of the organizer
 * @param stripeAccountId - The stripe account id of the organizer
 * @param userId - The id of the user
 * @returns The organizer object
 */
export async function createOrganizer(
  organizerName: string,
  stripeAccountId: string,
  userId: string,
) {
  const organizer = await db
    .insert(organizers)
    .values({
      organizer_name: organizerName,
      stripe_account_id: stripeAccountId,
      user_id: userId,
    })
    .returning();
  logger.info(`new organizer created: ${organizer[0].id}`);

  return organizer;
}
