import { text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import commonSchema from ".";

export const countryTable = commonSchema.table(
  "country",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    code: text("code").notNull(),
    nationality: text("nationality").notNull(),
    currency: text("currency").notNull(),
    phoneCode: text("phone_code").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => ({
    uniqueName: uniqueIndex("unique_name").on(t.name),
    uniqueCode: uniqueIndex("unique_code").on(t.code),
  }),
);

export type Country = typeof countryTable.$inferSelect;
export type NewCountry = typeof countryTable.$inferInsert;
export type UpdateCountry = Partial<NewCountry>;
