import { uuid, text, timestamp, index } from "drizzle-orm/pg-core";
import { organizersTable } from "@/db/schema";
import { organizerSchema } from "@/db/schema/organizer/index";
import { relations } from "drizzle-orm";

export const organizerSocialsTable = organizerSchema.table(
  "organizer_socials",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizerId: uuid("organizer_id")
      .notNull()
      .references(() => organizersTable.id),
    title: text("title").notNull(),
    link: text("link").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
  },
  (table: any) => [index("organizer_socials_organizer_id_idx").on(table.organizerId)],
);

export const organizerSocialsRelations = relations(organizerSocialsTable, ({ one }) => ({
  organizer: one(organizersTable, {
    fields: [organizerSocialsTable.organizerId],
    references: [organizersTable.id],
  }),
}));

export type OrganizerSocial = typeof organizerSocialsTable.$inferSelect;
export type NewOrganizerSocial = typeof organizerSocialsTable.$inferInsert;
export type UpdateOrganizerSocial = Partial<NewOrganizerSocial>;
