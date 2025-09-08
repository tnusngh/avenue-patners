import { index, integer, text, timestamp, uuid } from "drizzle-orm/pg-core";
import paymentsSchema from ".";
import { userTable } from "../user/users.db";
import { eventsTable } from "../event/events.db";
import { organizersTable } from "../organizer/organizers.db";
import { enumToPgEnum } from "../../../lib";
import { eventTicketCartTable } from "../event/event_ticket_cart.db";
import { eventPromosTable } from "@/db/schema/event/event_promos.db";
import { eventTrackingLinksTable } from "../event/event_tracking_links.db";

export enum EventTicketIntentStatus {
  PENDING = "pending",
  SUCCEEDED = "succeeded",
  FAILED = "failed",
  REFUNDED = "refunded",
}

export const eventTicketIntentStatusEnum = paymentsSchema.enum(
  "event_ticket_intent_status",
  enumToPgEnum(EventTicketIntentStatus),
);
export const eventTicketIntentTable = paymentsSchema.table(
  "event_ticket_intent",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    customerId: uuid("customer_id").references(() => userTable.id),
    eventId: uuid("event_id")
      .notNull()
      .references(() => eventsTable.id),
    cartId: uuid("cart_id")
      .notNull()
      .references(() => eventTicketCartTable.id),
    organizerId: uuid("organizer_id")
      .notNull()
      .references(() => organizersTable.id),
    stripeIntentId: text("stripe_intent_id"),
    stripeCustomerId: text("stripe_customer_id"),
    totalAmount: integer("amount").notNull(),
    currency: text("currency").notNull(),
    customerFirstName: text("customer_first_name").notNull(),
    customerLastName: text("customer_last_name"),
    customerEmail: text("customer_email"),
    status: eventTicketIntentStatusEnum("status")
      .notNull()
      .default(EventTicketIntentStatus.PENDING),
    failureReason: text("failure_reason"),
    succeededAt: timestamp("succeeded_at", { withTimezone: true }),
    failedAt: timestamp("failed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    promoId: uuid("promo_id").references(() => eventPromosTable.id),
    promoCode: text("promo_code"),
    trackingLinkId: uuid("tracking_link_id").references(() => eventTrackingLinksTable.id),
    timezone: text("timezone"),
  },
  (table) => [
    index("event_ticket_intent_customer_id_idx").on(table.customerId),
    index("event_ticket_intent_event_id_idx").on(table.eventId),
    index("event_ticket_intent_cart_id_idx").on(table.cartId),
    index("event_ticket_intent_organizer_id_idx").on(table.organizerId),
    index("event_ticket_intent_status_idx").on(table.status),
  ],
);

export type EventTicketIntent = typeof eventTicketIntentTable.$inferSelect;
export type NewEventTicketIntent = typeof eventTicketIntentTable.$inferInsert;
export type UpdateEventTicketIntent = Partial<NewEventTicketIntent>;
