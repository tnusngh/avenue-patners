import {
  type NewOrganizerSocial,
  organizerSocialsTable,
  type UpdateOrganizerSocial,
} from "@/db/schema/organizer/organizer_socials.db";
import logger from "@/lib/logger";
import { db } from "@/db/connection";
import { eq } from "drizzle-orm";

export namespace OrganizerSocialsService {
  /**
   * Create a new organizer social in db
   * @param payload - Payload for new social
   */
  export async function create(payload: NewOrganizerSocial) {
    try {
      return await db
        .insert(organizerSocialsTable)
        .values({
          organizerId: payload.organizerId,
          title: payload.title,
          link: payload.link,
        })
        .returning();
    } catch (err) {
      logger.error("Error creating organizer social", {
        module: "organizer",
        action: "service:organizerSocialsService:create",
        error: err,
        payload,
      });

      throw err;
    }
  }

  /**
   * Update organizer socials by id
   * @param id id of the social
   * @param payload new payload
   */
  export async function updateById(id: string, payload: UpdateOrganizerSocial) {
    try {
      const [updatedSocial] = await db
        .update(organizerSocialsTable)
        .set(payload)
        .where(eq(organizerSocialsTable.id, id))
        .returning();

      logger.audit("Organizer social updated", {
        module: "organizer",
        action: "service:organizerSocialsService:updateById",
        updatedSocial,
        id,
      });

      return updatedSocial;
    } catch (err) {
      logger.error("Error updating organizer social", {
        module: "organizer",
        action: "service:organizerSocialsService:updateById",
        error: err,
        id,
      });

      throw err;
    }
  }
}
