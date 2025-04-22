import { z } from "@hono/zod-openapi";

export const loginBodySchema = z.object({
  phone_number: z.string().min(10).max(15).openapi({
    description: "The phone number of the user",
    example: "+919876543210",
  }),
});
