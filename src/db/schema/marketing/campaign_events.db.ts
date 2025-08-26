import { timestamp, uuid, uniqueIndex, index } from "drizzle-orm/pg-core";
import marketingSchema from ".";
import { campaignTable } from "./campaign.db";
import { relations } from "drizzle-orm";
import { eventsTable } from "../event/events.db";
import { enumToPgEnum } from "@/lib";

export enum CampaignEventTargetAudience {
  CUSTOMERS = "customers",
  ABANDONED_CARTS = "abandoned_carts",
}

export const campaignEventTargetAudienceEnum = marketingSchema.enum(
  "campaign_event_target_audience",
  enumToPgEnum(CampaignEventTargetAudience),
);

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
    targetAudience: campaignEventTargetAudienceEnum("target_audience")
      .default(CampaignEventTargetAudience.CUSTOMERS)
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("campaign_events_unique_idx").on(table.campaignId, table.eventId),
    index("campaign_events_campaign_id_idx").on(table.campaignId),
    index("campaign_events_event_id_idx").on(table.eventId),
    index("campaign_events_target_audience_idx").on(table.targetAudience),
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
