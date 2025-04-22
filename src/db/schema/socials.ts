import { pgTable, uuid, text } from "drizzle-orm/pg-core";
import { organizers } from "./organizers";

export const socials = pgTable("socials", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizer_id: uuid("organizer_id")
    .notNull()
    .references(() => organizers.id),
  name: text("name").notNull(),
  link: text("link").notNull(),
});
