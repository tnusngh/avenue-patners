import { boolean, index, text, timestamp, uuid } from "drizzle-orm/pg-core";
import marketingSchema from ".";
import { contactListsTable } from "./contact_lists.db";
import { userTable } from "../user/users.db";
import { organizerCustomersTable } from "../organizer/organizer_customers.db";
import { relations } from "drizzle-orm";

export const contactListsContactsTable = marketingSchema.table(
  "contact_lists_contacts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    contactListId: uuid("contact_list_id")
      .references(() => contactListsTable.id)
      .notNull(),
    userId: uuid("user_id").references(() => userTable.id),
    organizerCustomerId: uuid("organizer_customer_id").references(() => organizerCustomersTable.id),
    name: text("name").notNull(),
    email: text("email"),
    phone: text("phone"),
    isSubscribed: boolean("is_subscribed").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("contact_lists_contacts_contact_list_id_idx").on(table.contactListId),
    index("contact_lists_contacts_user_id_idx").on(table.userId),
    index("contact_lists_contacts_organizer_customer_id_idx").on(table.organizerCustomerId),
  ],
);

export type NewContactListContact = typeof contactListsContactsTable.$inferInsert;
export type ContactListContact = typeof contactListsContactsTable.$inferSelect;
export type UpdateContactListContact = Partial<typeof contactListsContactsTable.$inferInsert>;

export const contactListsContactsTableRelations = relations(
  contactListsContactsTable,
  ({ one }) => ({
    contactList: one(contactListsTable, {
      fields: [contactListsContactsTable.contactListId],
      references: [contactListsTable.id],
    }),
    user: one(userTable, {
      fields: [contactListsContactsTable.userId],
      references: [userTable.id],
    }),
    organizerCustomer: one(organizerCustomersTable, {
      fields: [contactListsContactsTable.organizerCustomerId],
      references: [organizerCustomersTable.id],
    }),
  }),
);
