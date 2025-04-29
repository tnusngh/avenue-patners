import type { z } from "zod";
import type { Context, Next } from "hono";
import { zValidator as zv } from "@hono/zod-validator";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import type { ValidationTargets } from "hono/types";
import StatusCodes from "../config/status-codes";
import factory from "@/lib/factory";

type ZodObjectType = z.ZodObject<z.ZodRawShape>;

export function validateRequestMiddleware<T extends ZodObjectType>(
  schema: T,
  type: "json" | "formData" = "json",
) {
  return factory.createMiddleware(async (c: Context, next: Next) => {
    let data: unknown;
    try {
      if (type === "json") {
        data = await c.req.json();
      } else {
        const form = await c.req.formData();
        // ---- convert FormData to a plain object ----
        const obj: Record<string, any> = {};
        for (const [key, value] of form.entries()) {
          // if you expect files, your Zod schema can use z.instanceof(File)
          obj[key] = value;
        }
        data = obj;
      }
    } catch (err) {
      console.error("Body parse error:", err);
      data = {};
    }

    const result = schema.safeParse(data);
    if (!result.success) {
      const formatted: Record<string, string> = {};
      for (const issue of result.error.errors) {
        const path = issue.path.join(".") || "_";
        formatted[path] = issue.message;
      }
      logger.error("Validation errors:", formatted);
      throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
        message: "Validation errors",
        res: c.json(
          { message: "Validation errors", errors: formatted },
          StatusCodes.HTTP_400_BAD_REQUEST,
        ),
      });
    }

    // Optionally stash the validated data on context so handlers can use it:
    c.set("validatedBody", result.data);

    return next();
  });
}

/**
 * A wrapper around Hono's zValidator that formats errors in our custom format
 */
export function customZValidator<T extends z.ZodType, Target extends keyof ValidationTargets>(
  target: Target,
  schema: T,
) {
  return factory.createMiddleware(
    zv(target, schema, (result, c) => {
      if (!result.success) {
        const formatted: Record<string, string> = {};
        for (const issue of result.error.errors) {
          const path = issue.path.join(".") || "_";
          formatted[path] = issue.message;
        }
        logger.error("Validation errors:", formatted);
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          message: "Validation errors",
          res: c.json({ message: "Validation errors", errors: formatted }),
        });
      }
    }),
  );
}
