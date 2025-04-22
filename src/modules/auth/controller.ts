import type { Context } from "hono";
import { sign } from "jsonwebtoken";
import { eq } from "drizzle-orm";

import { env } from "@/config/env";
import { db } from "@/db/connection";
import { users } from "@/db/schema/users";

export async function loginHandler(c: Context) {
  try {
    const { phone_number } = await c.req.json();

    let user = await db.query.users.findFirst({
      where: eq(users.phoneNumber, phone_number),
    });

    if (!user) {
      [user] = await db
        .insert(users)
        .values({
          phoneNumber: phone_number,
        })
        .returning();
    }

    const access_token = sign({ userId: user.id }, env.JWT_SECRET, { expiresIn: "1d" });

    return c.json({ success: true, data: { user, access_token } });
  } catch (error) {
    console.error("Login error:", error);
    return c.json({ error: "Internal server error" }, 500);
  }
}
