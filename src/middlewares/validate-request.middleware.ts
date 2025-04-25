import type { z } from "zod";
import type { Context, Next } from "hono";
import logger from "@/lib/logger";

type ZodObjectType = z.ZodObject<z.ZodRawShape>;

export function validateRequestMiddleware<T extends ZodObjectType>(
  schema: T,
  type: "json" | "formData" = "json",
) {
  return async (c: Context, next: Next) => {
    let body: unknown;
    try {
      if (type === "json") {
        body = await c.req.json();
      } else {
        body = await c.req.formData();
      }
    } catch (_err) {
      body = {};
    }
    const result = schema.safeParse(body);
    if (!result.success) {
      const formattedErrors: Record<string, string> = {};
      result.error.errors.forEach((issue) => {
        const path = issue.path.join(".");
        formattedErrors[path || "_"] = issue.message;
      });
      logger.error("Validation errors:", formattedErrors);
      return c.json({ message: "Validation errors", errors: formattedErrors }, 400);
    }
    await next();
  };
}
