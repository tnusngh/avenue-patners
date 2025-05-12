import { createMiddleware } from "hono/factory";
import { env } from "@/config/env";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "../config/status-codes";

export function checkEnvironmentMiddleware(environment: typeof env.NODE_ENV) {
  return createMiddleware(async (c, next) => {
    if (env.NODE_ENV !== environment) {
      throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
        message: "Not Found",
      });
    }

    await next();
  });
}
