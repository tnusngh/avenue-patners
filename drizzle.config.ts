import "dotenv/config";
import { defineConfig } from "drizzle-kit";
import { env } from "@/config/env";

const DATABASE_URL = new URL(process.env.DATABASE_URL!);

export default defineConfig({
  out: "./drizzle",
  schema: "./src/db/schema/**/*.ts",
  dialect: "postgresql",
  dbCredentials: {
    host: DATABASE_URL.hostname,
    port: Number(DATABASE_URL.port) || 5432,
    user: DATABASE_URL.username,
    password: decodeURIComponent(DATABASE_URL.password),
    database: DATABASE_URL.pathname.slice(1),
    ssl: env.NODE_ENV === "development" ? false : { rejectUnauthorized: false },
  },
  casing: "snake_case",
});
