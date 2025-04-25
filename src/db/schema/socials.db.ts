import { pgTable, uuid, text } from "drizzle-orm/pg-core";
import { organizersTable } from "./organizers.db";

export const socials = pgTable("socials", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizerId: uuid("organizer_id")
    .notNull()
    .references(() => organizersTable.id),
  name: text("name").notNull(),
  link: text("link").notNull(),
});
