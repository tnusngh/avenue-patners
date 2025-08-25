import { timestamp, uuid, boolean, uniqueIndex, index } from "drizzle-orm/pg-core";
import marketingSchema from ".";
import { campaignTable } from "./campaign.db";
import { relations } from "drizzle-orm";
import { eventsTable } from "../event/events.db";

export const campaignEventsTable = marketingSchema.table(
  "campaign_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaignId: uuid("campaign_id")
      .references(() => campaignTable.id)
      .notNull(),
    eventId: uuid("event_id")
      .references(() => eventsTable.id)
      .notNull(),
    includeAbandonedCarts: boolean("include_abandoned_carts").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("campaign_events_unique_idx").on(table.campaignId, table.eventId),
    index("campaign_events_campaign_id_idx").on(table.campaignId),
    index("campaign_events_event_id_idx").on(table.eventId),
    index("campaign_events_abandoned_carts_idx").on(table.includeAbandonedCarts),
  ],
);

export type NewCampaignEvent = typeof campaignEventsTable.$inferInsert;
export type CampaignEvent = typeof campaignEventsTable.$inferSelect;
export type UpdateCampaignEvent = Partial<typeof campaignEventsTable.$inferInsert>;

export const campaignEventsRelations = relations(campaignEventsTable, ({ one }) => ({
  campaign: one(campaignTable, {
    fields: [campaignEventsTable.campaignId],
    references: [campaignTable.id],
  }),
  event: one(eventsTable, {
    fields: [campaignEventsTable.eventId],
    references: [eventsTable.id],
  }),
}));
