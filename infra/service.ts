// import { cache } from "./cache";
import { cluster } from "./cluster";
import { DATABASE_URL, postgres } from "./rds";
import { bucket, BUCKET_NAME } from "./s3";
import { ses } from "./ses";

export const apiGateway = new sst.aws.Service("ApiGateway", {
  cluster,
  architecture: "arm64",
  scaling:
    $app.stage === "production"
      ? { max: 10, min: 2, cpuUtilization: 80, memoryUtilization: 70 }
      : { max: 1, min: 1 },
  cpu: "1 vCPU",
  memory: "2 GB",
  loadBalancer: ["production", "dev"].includes($app.stage)
    ? {
        rules: [
          { listen: "80/http", forward: "8000/http" },
          { listen: "443/https", forward: "8000/http" },
        ],
        domain: ($app.stage === "production" ? "api" : "stage.api") + ".avenueticket.com",
      }
    : undefined,
  image: { dockerfile: "Dockerfile" },
  // link: [bucket, postgres, cache, ses],
  link: [bucket, postgres, ses],
  environment: {
    PORT: process.env.PORT!,
    NODE_ENV: process.env.NODE_ENV!,
    DATABASE_URL,

    // REDIS_CLUSTER: String(["production", "dev"].includes($app.stage)),
    // REDIS_HOST: $interpolate`${cache.host}`,
    // REDIS_PORT: $interpolate`${cache.port}`,
    // REDIS_USERNAME: $interpolate`${cache.username}`,
    // REDIS_PASSWORD: $interpolate`${cache.password}`,

    OPENPHONE_API_KEY: process.env.OPENPHONE_API_KEY!,
    OPENPHONE_FROM_NUMBER: process.env.OPENPHONE_FROM_NUMBER!,
    OPENPHONE_USER_ID: process.env.OPENPHONE_USER_ID!,
    ACCESS_TOKEN_PRIVATE_KEY: process.env.ACCESS_TOKEN_PRIVATE_KEY!,
    ACCESS_TOKEN_PUBLIC_KEY: process.env.ACCESS_TOKEN_PUBLIC_KEY!,
    REFRESH_TOKEN_PRIVATE_KEY: process.env.REFRESH_TOKEN_PRIVATE_KEY!,
    REFRESH_TOKEN_PUBLIC_KEY: process.env.REFRESH_TOKEN_PUBLIC_KEY!,
    AWS_REGION: process.env.AWS_REGION!,
    AWS_ACCESS_KEY_ID: process.env.AWS_ACCESS_KEY_ID!,
    AWS_SECRET_ACCESS_KEY: process.env.AWS_SECRET_ACCESS_KEY!,
    AWS_FROM_EMAIL: process.env.AWS_FROM_EMAIL!,
    AWS_S3_BUCKET: BUCKET_NAME,
    FRONTEND_BASE_URL: process.env.FRONTEND_BASE_URL!,
    PARTNERS_BASE_URL: process.env.PARTNERS_BASE_URL!,
    STRIPE_LIVE_SECRET_KEY: process.env.STRIPE_LIVE_SECRET_KEY!,
    STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET!,
    STRIPE_WEBHOOK_CONNECT_SECRET: process.env.STRIPE_WEBHOOK_CONNECT_SECRET!,
  },
});
