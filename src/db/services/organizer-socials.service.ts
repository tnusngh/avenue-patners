import {
  type NewOrganizerSocial,
  organizerSocialsTable,
  type UpdateOrganizerSocial,
} from "@/db/schema/organizer/organizer_socials.db";
import logger from "@/lib/logger";
import { db } from "@/db/connection";
import { eq, and, notInArray } from "drizzle-orm";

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

  /**
   * get organizer details by id
   * @param organizerId - id of the organizer
   */
  export async function getByOrganizerId(organizerId: string) {
    return db
      .select()
      .from(organizerSocialsTable)
      .where(eq(organizerSocialsTable.organizerId, organizerId));
  }

  /**
   * Update multiple socials in a transaction (atomic)
   * @param organizerId - id of the organizer
   * @param socials - array of socials to update/create
   */
  export async function upsertMany(
    organizerId: string,
    socials: Array<{ id?: string; title: string; link: string }>,
  ) {
    // Check for duplicate titles or links in the payload
    const seenTitles = new Set();
    const seenLinks = new Set();
    for (const social of socials) {
      if (seenTitles.has(social.title) || seenLinks.has(social.link)) {
        throw {
          status: 400,
          message: "Duplicate social title or link in request.",
          error: {
            code: "ORGANIZER_SOCIALS_DUPLICATE_IN_PAYLOAD",
            details: { title: social.title, link: social.link },
          },
        };
      }
      seenTitles.add(social.title);
      seenLinks.add(social.link);
    }
    // Count existing socials in DB
    const existingSocials = await db
      .select()
      .from(organizerSocialsTable)
      .where(eq(organizerSocialsTable.organizerId, organizerId));
    const existingCount = existingSocials.length;
    const newSocialsCount = socials.filter((s) => !s.id).length;

    // Check if total socials would exceed limit (only if not clearing all)
    if (socials.length > 0 && existingCount + newSocialsCount > 10) {
      throw {
        status: 400,
        message: `Organizer cannot have more than 10 socials, you can only add ${10 - existingCount} more.`,
        error: {
          code: "ORGANIZER_SOCIALS_LIMIT_EXCEEDED",
          details: { currentCount: existingCount + newSocialsCount, maxAllowed: 10 },
        },
      };
    }

    // Atomic upsert (update or create) using transaction
    return await db.transaction(async (tx) => {
      // If empty array provided, delete all existing socials
      if (socials.length === 0) {
        await tx
          .delete(organizerSocialsTable)
          .where(eq(organizerSocialsTable.organizerId, organizerId));
        return [];
      }

      // Get IDs of socials being updated to know which ones to delete
      const socialIdsToKeep = socials.filter((s) => s.id).map((s) => s.id!);

      // Delete socials that are not in the new list
      if (socialIdsToKeep.length > 0) {
        await tx
          .delete(organizerSocialsTable)
          .where(
            and(
              eq(organizerSocialsTable.organizerId, organizerId),
              notInArray(organizerSocialsTable.id, socialIdsToKeep),
            ),
          );
      } else {
        // If no existing socials are being kept, delete all
        await tx
          .delete(organizerSocialsTable)
          .where(eq(organizerSocialsTable.organizerId, organizerId));
      }

      // Update or create socials
      for (const social of socials) {
        if (social.id) {
          await tx
            .update(organizerSocialsTable)
            .set({ title: social.title, link: social.link })
            .where(eq(organizerSocialsTable.id, social.id));
        } else {
          await tx
            .insert(organizerSocialsTable)
            .values({ organizerId, title: social.title, link: social.link });
        }
      }
    });
  }
}
