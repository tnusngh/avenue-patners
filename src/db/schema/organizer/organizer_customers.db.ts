import { organizerSchema } from "@/db/schema/organizer/index";
import { boolean, index, integer, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { organizersTable, userTable } from "@/db/schema";
import { relations } from "drizzle-orm";
import { enumToPgEnum } from "../../../lib";

export enum OrganizerCustomerType {
  IMPORTED = "imported",
  USER = "user",
}

export const organizerCustomerTypeEnum = organizerSchema.enum(
  "organizer_customer_type",
  enumToPgEnum(OrganizerCustomerType),
);

export const organizerCustomersTable = organizerSchema.table(
  "organizer_customers",
  {
    id: uuid("id").primaryKey().defaultRandom().notNull(),
    customerId: uuid("user_id").references(() => userTable.id),
    organizerId: uuid("organizer_id")
      .references(() => organizersTable.id)
      .notNull(),
    isRestricted: boolean("is_restricted").notNull().default(false),
    ticketsBought: integer("tickets_bought").notNull(),
    totalTicketAmountSpent: integer("total_ticket_amount_spent").notNull().default(0),
    lastBoughtAt: timestamp("last_bought_at", { withTimezone: true }),
    firstName: text("first_name"),
    lastName: text("last_name"),
    email: text("email"),
    phone: text("phone"),
    type: organizerCustomerTypeEnum("type").default(OrganizerCustomerType.USER).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table: any) => [
    index("organizer_customers_customer_id_idx").on(table.customerId),
    index("organizer_customers_organizer_id_idx").on(table.organizerId),
    uniqueIndex("organizer_customers_organizer_customer_unique_idx").on(
      table.organizerId,
      table.customerId,
    ),
  ],
);

export const organizerCustomersRelations = relations(organizerCustomersTable, ({ one }) => ({
  customer: one(userTable, {
    fields: [organizerCustomersTable.customerId],
    references: [userTable.id],
  }),
  organizer: one(organizersTable, {
    fields: [organizerCustomersTable.organizerId],
    references: [organizersTable.id],
  }),
}));

export type OrganizerCustomer = typeof organizerCustomersTable.$inferSelect;
export type NewOrganizerCustomer = typeof organizerCustomersTable.$inferInsert;
export type UpdateOrganizerCustomer = Partial<NewOrganizerCustomer>;
