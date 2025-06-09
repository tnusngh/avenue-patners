import { uuid, text, timestamp } from "drizzle-orm/pg-core";
import { organizersTable } from "@/db/schema";
import organizerSchema from "@/db/schema/organizer/index";

export const organizerSocialsTable = organizerSchema.table("organizer_socials", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizerId: uuid("organizer_id")
    .notNull()
    .references(() => organizersTable.id),
  name: text("name").notNull(),
  link: text("link").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
});
