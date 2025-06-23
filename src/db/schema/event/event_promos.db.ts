import { eventsTable } from "./events.db";
import { eventTicketsTable } from "./event_tickets.db";
import { uuid, text, numeric, timestamp, boolean, integer, index } from "drizzle-orm/pg-core";
import eventSchema from ".";

export const eventPromosTable = eventSchema.table(
  "event_promos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizerId: uuid("organizer_id").notNull(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => eventsTable.id),
    code: text("code").notNull(),
    discountType: text("discount_type").notNull(), // 'percent' or 'fixed'
    discountValue: numeric("discount_value").notNull(),
    startTime: timestamp("start_time", { withTimezone: true }).notNull(),
    endTime: timestamp("end_time", { withTimezone: true }).notNull(),
    isActive: boolean("is_active").notNull().default(true),
    maxRedeemAmount: numeric("max_redeem_amount").notNull(), // can be set to a very high value for 'infinite'
    totalRedeemed: numeric("total_redeemed").notNull().default("0"),
    totalSales: integer("total_sales").notNull().default(0),
    totalRevenue: numeric("total_revenue").notNull().default("0"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("event_promos_event_id_idx").on(table.eventId),
    index("event_promos_organizer_id_idx").on(table.organizerId),
    index("event_promos_code_idx").on(table.code),
  ],
);

export const eventPromosEventTicketsTable = eventSchema.table(
  "event_promos_event_tickets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    promoId: uuid("promo_id")
      .notNull()
      .references(() => eventPromosTable.id),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => eventTicketsTable.id),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("event_promos_event_tickets_promo_id_idx").on(table.promoId),
    index("event_promos_event_tickets_ticket_id_idx").on(table.ticketId),
  ],
);

export type EventPromo = typeof eventPromosTable.$inferSelect;
export type NewEventPromo = typeof eventPromosTable.$inferInsert;

export type EventPromoEventTicket = typeof eventPromosEventTicketsTable.$inferSelect;
export type NewEventPromoEventTicket = typeof eventPromosEventTicketsTable.$inferInsert;
