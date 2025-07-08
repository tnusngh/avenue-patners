import { timestamp, uuid, uniqueIndex, index } from "drizzle-orm/pg-core";
import marketingSchema from ".";
import { campaignTable } from "./campaign.db";
import { relations } from "drizzle-orm";
import { contactListsTable } from "./contact_lists.db";

export const campaignContactListsTable = marketingSchema.table(
  "campaign_contact_lists",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaignId: uuid("campaign_id")
      .references(() => campaignTable.id)
      .notNull(),
    contactListId: uuid("contact_list_id")
      .references(() => contactListsTable.id)
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("campaign_contact_lists_unique_idx").on(table.campaignId, table.contactListId),
    index("campaign_contact_lists_campaign_id_idx").on(table.campaignId),
    index("campaign_contact_lists_contact_list_id_idx").on(table.contactListId),
  ],
);

export type NewCampaignContactList = typeof campaignContactListsTable.$inferInsert;
export type CampaignContactList = typeof campaignContactListsTable.$inferSelect;
export type UpdateCampaignContactList = Partial<typeof campaignContactListsTable.$inferInsert>;

export const campaignContactListsTableRelations = relations(
  campaignContactListsTable,
  ({ one }) => ({
    campaign: one(campaignTable, {
      fields: [campaignContactListsTable.campaignId],
      references: [campaignTable.id],
    }),
    contactList: one(contactListsTable, {
      fields: [campaignContactListsTable.contactListId],
      references: [contactListsTable.id],
    }),
  }),
);
