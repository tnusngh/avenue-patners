import { eventsTable } from "./events.db";
import { eventTicketsTable } from "./event_tickets.db";
import { uuid, text, timestamp, boolean, integer, index, jsonb } from "drizzle-orm/pg-core";
import eventSchema from ".";
import { relations } from "drizzle-orm";
import { enumToPgEnum } from "../../../lib";

export interface EventPromoStats {
  totalRedeemed?: number;
  totalSales?: number;
  totalRevenue?: number;
}

export enum EventPromoDiscountType {
  PERCENT = "percent",
  FIXED = "fixed",
}

const promoDiscountTypeEnum = eventSchema.enum(
  "promo_discount_type",
  enumToPgEnum(EventPromoDiscountType),
);

export const eventPromosTable = eventSchema.table(
  "event_promos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizerId: uuid("organizer_id").notNull(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => eventsTable.id),
    code: text("code").notNull(),
    discountType: promoDiscountTypeEnum("discount_type").notNull(), // 'percent' or 'fixed'
    discountValue: integer("discount_value").notNull(),
    startTime: timestamp("start_time", { withTimezone: true }).notNull(),
    endTime: timestamp("end_time", { withTimezone: true }).notNull(),
    isActive: boolean("is_active").notNull().default(true),
    maxRedeemAmount: integer("max_redeem_amount").notNull(),
    stats: jsonb("stats")
      .default({
        totalRedeemed: 0,
        totalSales: 0,
        totalRevenue: 0,
      })
      .notNull()
      .$type<EventPromoStats>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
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

export const eventPromosTableRelations = relations(eventPromosTable, ({ one, many }) => ({
  event: one(eventsTable, {
    fields: [eventPromosTable.eventId],
    references: [eventsTable.id],
  }),
  tickets: many(eventPromosEventTicketsTable),
  organizer: one(eventsTable, {
    fields: [eventPromosTable.organizerId],
    references: [eventsTable.organizerId],
  }),
}));

export const eventPromosEventTicketsTableRelations = relations(
  eventPromosEventTicketsTable,
  ({ one }) => ({
    promo: one(eventPromosTable, {
      fields: [eventPromosEventTicketsTable.promoId],
      references: [eventPromosTable.id],
    }),
    ticket: one(eventTicketsTable, {
      fields: [eventPromosEventTicketsTable.ticketId],
      references: [eventTicketsTable.id],
    }),
  }),
);

export type EventPromo = typeof eventPromosTable.$inferSelect;
export type NewEventPromo = typeof eventPromosTable.$inferInsert;

export type EventPromoEventTicket = typeof eventPromosEventTicketsTable.$inferSelect;
export type NewEventPromoEventTicket = typeof eventPromosEventTicketsTable.$inferInsert;
