import { createMiddleware } from "hono/factory";
import { env } from "@/config/env";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "../config/status-codes";

export function enforceEnvironmentMiddleware(environments: (typeof env.NODE_ENV)[]) {
  return createMiddleware(async (c, next) => {
    if (!environments.includes(env.NODE_ENV)) {
      throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
        message: "Not Found",
      });
    }

    await next();
  });
}
