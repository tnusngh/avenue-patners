import { uuid, timestamp, index } from "drizzle-orm/pg-core";
import marketingSchema from ".";
import { campaignTable } from "./campaign.db";
import { organizersTable } from "../organizer/organizers.db";
import { contactListsContactsTable } from "./contact_lists_contacts.db";
import { relations } from "drizzle-orm";

/**
 * Tracks campaign/organizer-level unsubscriptions for contacts.
 * - If campaignId is set, the contact is unsubscribed from that campaign.
 * - If organizerId is set (and campaignId is null), the contact is unsubscribed from all campaigns of that organizer.
 */
export const campaignUnsubscribesTable = marketingSchema.table(
  "unsubscribes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    contactId: uuid("contact_id")
      .references(() => contactListsContactsTable.id)
      .notNull(),
    campaignId: uuid("campaign_id").references(() => campaignTable.id),
    organizerId: uuid("organizer_id").references(() => organizersTable.id),
    unsubscribedAt: timestamp("unsubscribed_at", { withTimezone: true }).defaultNow(),
  },
  (table) => [
    index("unsubscribes_contact_id_idx").on(table.contactId),
    index("unsubscribes_campaign_id_idx").on(table.campaignId),
    index("unsubscribes_organizer_id_idx").on(table.organizerId),
  ],
);

export type NewCampaignUnsubscribe = typeof campaignUnsubscribesTable.$inferInsert;
export type CampaignUnsubscribe = typeof campaignUnsubscribesTable.$inferSelect;
export type UpdateCampaignUnsubscribe = Partial<typeof campaignUnsubscribesTable.$inferInsert>;

export const campaignUnsubscribesRelations = relations(campaignUnsubscribesTable, ({ one }) => ({
  contact: one(contactListsContactsTable, {
    fields: [campaignUnsubscribesTable.contactId],
    references: [contactListsContactsTable.id],
  }),
  campaign: one(campaignTable, {
    fields: [campaignUnsubscribesTable.campaignId],
    references: [campaignTable.id],
  }),
  organizer: one(organizersTable, {
    fields: [campaignUnsubscribesTable.organizerId],
    references: [organizersTable.id],
  }),
}));
