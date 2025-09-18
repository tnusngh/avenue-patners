import {
    type NewOrganizerSettings,
    organizerSettingsTable,
    type UpdateOrganizerSettings,
} from "@/db/schema/organizer/organizer_settings.db";
import logger from "@/lib/logger";
import { db } from "@/db/connection";
import { eq } from "drizzle-orm";

export namespace OrganizerSettingsService {
    /**
      * Create a new organizer settings in db
      * @param payload - Payload for new settings
      */
    export async function create(payload: NewOrganizerSettings) {
        try {
            return await db
                .insert(organizerSettingsTable)
                .values({
                    organizerId: payload.organizerId,
                    payoutSchedule: payload.payoutSchedule,
                })
                .returning();
        } catch (err) {
            logger.error("Error creating organizer settings", {
                module: "organizer",
                action: "service:organizerSettingsService:create",
                error: err,
                payload,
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
            .from(organizerSettingsTable)
            .where(eq(organizerSettingsTable.organizerId, organizerId));
    }

    /**
     * Update organizer settings by organizer id
     * @param organizerId id of the organizer
     * @param payload new payload
     */
    export async function updateByOrganizerId(organizerId: string, payload: UpdateOrganizerSettings) {
        try {
            const [updatedSettings] = await db
                .update(organizerSettingsTable)
                .set({
                    payoutSchedule: payload.payoutSchedule,
                    updatedAt: new Date(),
                })
                .where(eq(organizerSettingsTable.organizerId, organizerId))
                .returning();

            logger.audit("Organizer settings updated by organizer ID", {
                module: "organizer",
                action: "service:organizerSettingsService:updateByOrganizerId",
                updatedSettings,
                organizerId,
            });

            return updatedSettings;
        } catch (err) {
            logger.error("Error updating organizer settings by organizer ID", {
                module: "organizer",
                action: "service:organizerSettingsService:updateByOrganizerId",
                error: err,
                organizerId,
            });

            throw err;
        }
    }
}
