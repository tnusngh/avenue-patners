import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";

export const env = createEnv({
  server: {
    PORT: z.number().optional().default(8000),
    MONGODB_URI: z.string().url(),
    JWT_SECRET: z.string().min(1),
  },
  runtimeEnvStrict: {
    PORT: process.env.PORT,
    MONGODB_URI: process.env.MONGODB_URI,
    JWT_SECRET: process.env.JWT_SECRET,
  },
});
