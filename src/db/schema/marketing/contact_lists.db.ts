import { index, jsonb, text, timestamp, uuid } from "drizzle-orm/pg-core";
import marketingSchema from ".";
import { relations } from "drizzle-orm";
import { contactListsContactsTable } from "./contact_lists_contacts.db";
import { organizersTable } from "../organizer/organizers.db";
import { campaignContactListsTable } from "./campaign_contact_lists.db";

interface Stats {
  totalContacts: number;
  totalSubscribed: number;
}

export const contactListsTable = marketingSchema.table(
  "contact_lists",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: text("title").notNull(),
    description: text("description"),
    organizerId: uuid("organizer_id")
      .references(() => organizersTable.id)
      .notNull(),
    stats: jsonb("stats").$type<Stats>().default({
      totalContacts: 0,
      totalSubscribed: 0,
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [index("contact_lists_organizer_id_idx").on(table.organizerId)],
);

export type NewContactList = typeof contactListsTable.$inferInsert;
export type ContactList = typeof contactListsTable.$inferSelect;
export type UpdateContactList = Partial<typeof contactListsTable.$inferInsert>;

export const contactListsTableRelations = relations(contactListsTable, ({ many, one }) => ({
  contacts: many(contactListsContactsTable),
  organizer: one(organizersTable, {
    fields: [contactListsTable.organizerId],
    references: [organizersTable.id],
  }),
  campaignToContactLists: many(campaignContactListsTable),
}));
