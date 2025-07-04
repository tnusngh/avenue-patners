import { text, timestamp, uuid } from "drizzle-orm/pg-core";
import marketingSchema from ".";
import { relations } from "drizzle-orm";
import { contactListsContactsTable } from "./contact_lists_contacts.db";

export const contactListsTable = marketingSchema.table("contact_lists", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  description: text("description"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});

export type NewContactList = typeof contactListsTable.$inferInsert;
export type ContactList = typeof contactListsTable.$inferSelect;
export type UpdateContactList = Partial<typeof contactListsTable.$inferInsert>;

export const contactListsTableRelations = relations(contactListsTable, ({ many }) => ({
  contacts: many(contactListsContactsTable),
}));
