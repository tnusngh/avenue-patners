import { uuid, text, timestamp, index, jsonb } from "drizzle-orm/pg-core";
import marketingSchema from ".";
import { organizersTable } from "../organizer/organizers.db";
import { relations } from "drizzle-orm";
import { campaignContactListsTable } from "./campaign_contact_lists.db";
import { enumToPgEnum } from "@/lib";
import { campaignEventsTable } from "./campaign_events.db";

export enum CampaignStatus {
  DRAFT = "draft",
  SENT = "sent",
  PROCESSING = "processing",
  FAILED = "failed",
}

export interface CampaignStats {
  emailsSent?: number;
  smsSent?: number;
  totalContacts?: number;
  totalSubscribed?: number;
}

export const campaignStatusEnum = marketingSchema.enum(
  "campaign_status",
  enumToPgEnum(CampaignStatus),
);

export enum CampaignType {
  EMAIL = "email",
  SMS = "sms",
}

export enum CampaignIntention {
  PROMOTION = "promotion",
  ANNOUNCEMENT = "announcement",
}

export const campaignType = marketingSchema.enum("campaign_type", enumToPgEnum(CampaignType));
export const campaignIntention = marketingSchema.enum(
  "campaign_intention",
  enumToPgEnum(CampaignIntention),
);

export const campaignTable = marketingSchema.table(
  "campaign",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: text("title").notNull(),
    description: text("description"),
    organizerId: uuid("organizer_id")
      .references(() => organizersTable.id)
      .notNull(),
    content: text("content").notNull(),
    status: campaignStatusEnum("status").notNull().default(CampaignStatus.DRAFT),
    type: campaignType("type").notNull(),
    subject: text("subject").notNull(),
    intention: campaignIntention("intention").notNull(),
    stats: jsonb("stats")
      .default({
        emailsSent: 0,
        smsSent: 0,
        totalContacts: 0,
        totalSubscribed: 0,
      })
      .notNull()
      .$type<CampaignStats>(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [index("campaign_organizer_id_idx").on(table.organizerId)],
);

export type NewCampaign = typeof campaignTable.$inferInsert;
export type Campaign = typeof campaignTable.$inferSelect;
export type UpdateCampaign = Partial<typeof campaignTable.$inferInsert>;

export const campaignRelations = relations(campaignTable, ({ one, many }) => ({
  organizer: one(organizersTable, {
    fields: [campaignTable.organizerId],
    references: [organizersTable.id],
  }),
  campaignToContactLists: many(campaignContactListsTable),
  campaignToEvents: many(campaignEventsTable),
}));
