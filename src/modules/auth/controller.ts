import type { Context } from "hono";
import { sign } from "jsonwebtoken";
import { eq } from "drizzle-orm";

import { env } from "@/config/env";
import { db } from "@/db/connection";
import { users } from "@/db/schema";

import { UserConfigSerializer } from "./serializers";

export async function loginHandler(c: Context) {
  try {
    const { phone_number } = await c.req.json();

    let user = await db.query.users.findFirst({
      where: eq(users.phone_number, phone_number),
    });

    if (!user) {
      [user] = await db.insert(users).values({ phone_number }).returning();
    }

    const accessToken = sign({ userId: user.id }, env.JWT_SECRET, { expiresIn: "1h" });

    const refreshToken = sign({ userId: user.id }, env.JWT_SECRET, { expiresIn: "30d" });

    return c.json({
      success: true,
      data: {
        user_details: UserConfigSerializer(user),
        access_token: accessToken,
        refresh_token: refreshToken,
      },
    });
  } catch (error) {
    console.error("Login error:", error);
    return c.json({ error: "Internal server error" }, 500);
  }
}
