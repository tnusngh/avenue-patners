import type { z } from "zod";
import type { Context, Next } from "hono";
import logger from "@/lib/logger";

type ZodObjectType = z.ZodObject<z.ZodRawShape>;

export function validateRequestMiddleware<T extends ZodObjectType>(
  schema: T,
  type: "json" | "formData" = "json",
) {
  return async (c: Context, next: Next) => {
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
      return c.json({ message: "Validation errors", errors: formatted }, 400);
    }

    // Optionally stash the validated data on context so handlers can use it:
    c.set("validatedBody", result.data);

    return next();
  };
}
