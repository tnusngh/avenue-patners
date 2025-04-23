import type { z } from "zod";
import { ZodError } from "zod";
import type { Context, Next } from "hono";
import logger from "@/lib/logger";

type ZodObjectType = z.ZodObject<z.ZodRawShape>;

export function validateRequest<T extends ZodObjectType>(schema: T) {
  return async (c: Context, next: Next) => {
    try {
      const body = await c.req.json();
      schema.parse(body);
      await next();
    } catch (error) {
      if (error instanceof ZodError) {
        const formattedErrors: Record<string, string> = {};

        error.errors.forEach((issue) => {
          const path = issue.path.join(".");
          formattedErrors[path] = issue.message;
        });

        return c.json({ message: "validation error", errors: formattedErrors }, 400);
      }

      logger.error("Validation error:", error);
      return c.json({ message: "Internal server error" }, 500);
    }
  };
}
