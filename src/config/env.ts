import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().optional().default(8000),
  MONGODB_URI: z.string().url(),
  JWT_SECRET: z.string().min(1),
});

export const env = envSchema.parse({
  PORT: process.env.PORT,
  MONGODB_URI: process.env.MONGODB_URI,
  JWT_SECRET: process.env.JWT_SECRET,
});
