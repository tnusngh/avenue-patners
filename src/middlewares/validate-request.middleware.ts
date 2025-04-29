import type { z } from "zod";
import { zValidator as zv } from "@hono/zod-validator";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import type { ValidationTargets } from "hono/types";
import StatusCodes from "../config/status-codes";
import factory from "@/lib/factory";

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
