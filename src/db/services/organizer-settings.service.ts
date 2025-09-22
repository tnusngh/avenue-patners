import {
    type NewOrganizerSettings,
    organizerSettingsTable,
    type UpdateOrganizerSettings,
} from "@/db/schema/organizer/organizer_settings.db";
import logger from "@/lib/logger";
import { db } from "@/db/connection";
import { and, eq } from "drizzle-orm";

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
    export async function getByOrganizerId(
        organizerId: string,
        options?: {
            serialize?: boolean;
        }
    ) {
        try {
            const whereConditions = [eq(organizerSettingsTable.organizerId, organizerId)];

            const results = await db.query.organizerSettingsTable.findMany({
                where: and(...whereConditions),
                columns: options?.serialize
                    ? {
                        organizerId: true,
                        payoutSchedule: true,
                        createdAt: true,
                        updatedAt: true,
                    }
                    : undefined,
            });

            return results;
        } catch (err) {
            logger.error("Error fetching organizer settings by ID", {
                module: "organizer",
                action: "service:organizerSettingsService:getByOrganizerId",
                error: err,
                organizerId,
            });
            throw err;
        }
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

    export async function upsertByOrganizerId(
        organizerId: string,
        payload: UpdateOrganizerSettings
    ) {
        try {
            const existing = await OrganizerSettingsService.getByOrganizerId(organizerId);

            if (existing.length > 0) {
                return OrganizerSettingsService.updateByOrganizerId(organizerId, payload);
            } else {
                return OrganizerSettingsService.create({
                    organizerId,
                    payoutSchedule: payload.payoutSchedule,
                });
            }
        } catch (err) {
            logger.error("Error upserting organizer settings", {
                module: "organizer",
                action: "service:organizerSettingsService:upsertByOrganizerId",
                error: err,
                organizerId,
                payload,
            });
            throw err;
        }
    }

}
