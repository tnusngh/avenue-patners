import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().optional().default(8000),
  DATABASE_URL: z.string().url(),

  // REDIS_CLUSTER: z.coerce.boolean(),
  // REDIS_HOST: z.string(),
  // REDIS_PORT: z.coerce.number(),
  // REDIS_USERNAME: z.string(),
  // REDIS_PASSWORD: z.string(),

  NODE_ENV: z.enum(["development", "production", "stage"]),
  ACCESS_TOKEN_PRIVATE_KEY: z.string().min(1),
  ACCESS_TOKEN_PUBLIC_KEY: z.string().min(1),
  REFRESH_TOKEN_PRIVATE_KEY: z.string().min(1),
  REFRESH_TOKEN_PUBLIC_KEY: z.string().min(1),
  // OPENPHONE_API_KEY: z.string().min(1),
  // OPENPHONE_FROM_NUMBER: z.string().min(1),
  // OPENPHONE_USER_ID: z.string().min(1),
  TELNYX_API_KEY: z.string().min(1),
  TELNYX_FROM_NUMBER: z.string().min(1),
  AWS_ACCESS_KEY_ID: z.string().min(1),
  AWS_SECRET_ACCESS_KEY: z.string().min(1),
  AWS_REGION: z.string().min(1),
  AWS_FROM_EMAIL: z.string().min(1),
  AWS_S3_BUCKET: z.string().min(1),
  STRIPE_LIVE_SECRET_KEY: z.string().min(1),
  STRIPE_WEBHOOK_SECRET: z.string().min(1),
  STRIPE_WEBHOOK_CONNECT_SECRET: z.string().min(1),
  FRONTEND_BASE_URL: z.string().min(1),
  PARTNERS_BASE_URL: z.string().min(1),
  STRIPE_PLATFORM_ACCOUNT_ID: z.string().min(1),
});

// Helper function to process PEM keys
function processPemKey(key: string): string {
  if (!key) return "";

  // Handle various newline formats that can come from AWS Secrets Manager
  return key
    .replace(/\\n/g, "\n") // Handle double backslash newlines
    .replace(/\\r\\n/g, "\n") // Handle Windows-style line endings
    .replace(/\\r/g, "\n") // Handle carriage returns
    .replace(/\r\n/g, "\n") // Handle actual Windows line endings
    .replace(/\r/g, "\n"); // Handle actual carriage returns
}

export const env = envSchema.parse({
  PORT: process.env.PORT,
  DATABASE_URL: process.env.DATABASE_URL,

  // REDIS_CLUSTER: process.env.REDIS_CLUSTER,
  // REDIS_HOST: process.env.REDIS_HOST,
  // REDIS_PORT: process.env.REDIS_PORT,
  // REDIS_USERNAME: process.env.REDIS_USERNAME,
  // REDIS_PASSWORD: process.env.REDIS_PASSWORD,

  NODE_ENV: process.env.NODE_ENV,
  ACCESS_TOKEN_PRIVATE_KEY: process.env.ACCESS_TOKEN_PRIVATE_KEY
    ? processPemKey(process.env.ACCESS_TOKEN_PRIVATE_KEY)
    : "",
  ACCESS_TOKEN_PUBLIC_KEY: process.env.ACCESS_TOKEN_PUBLIC_KEY
    ? processPemKey(process.env.ACCESS_TOKEN_PUBLIC_KEY)
    : "",
  REFRESH_TOKEN_PRIVATE_KEY: process.env.REFRESH_TOKEN_PRIVATE_KEY
    ? processPemKey(process.env.REFRESH_TOKEN_PRIVATE_KEY)
    : "",
  REFRESH_TOKEN_PUBLIC_KEY: process.env.REFRESH_TOKEN_PUBLIC_KEY
    ? processPemKey(process.env.REFRESH_TOKEN_PUBLIC_KEY)
    : "",
  // OPENPHONE_API_KEY: process.env.OPENPHONE_API_KEY,
  // OPENPHONE_FROM_NUMBER: process.env.OPENPHONE_FROM_NUMBER,
  // OPENPHONE_USER_ID: process.env.OPENPHONE_USER_ID,
  TELNYX_API_KEY: process.env.TELNYX_API_KEY,
  TELNYX_FROM_NUMBER: process.env.TELNYX_FROM_NUMBER,
  AWS_ACCESS_KEY_ID: process.env.AWS_ACCESS_KEY_ID,
  AWS_SECRET_ACCESS_KEY: process.env.AWS_SECRET_ACCESS_KEY,
  AWS_FROM_EMAIL: process.env.AWS_FROM_EMAIL,
  AWS_REGION: process.env.AWS_REGION,
  AWS_S3_BUCKET: process.env.AWS_S3_BUCKET,
  STRIPE_LIVE_SECRET_KEY: process.env.STRIPE_LIVE_SECRET_KEY,
  STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET,
  STRIPE_WEBHOOK_CONNECT_SECRET: process.env.STRIPE_WEBHOOK_CONNECT_SECRET,
  FRONTEND_BASE_URL: process.env.FRONTEND_BASE_URL,
  PARTNERS_BASE_URL: process.env.PARTNERS_BASE_URL,
  STRIPE_PLATFORM_ACCOUNT_ID: process.env.STRIPE_PLATFORM_ACCOUNT_ID,
});
