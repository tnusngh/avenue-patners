import type { Context } from "hono";
import { sign } from "jsonwebtoken";

import { env } from "@/config/env";

import { UserModel, UserRoles } from "@/db/models";

export const login = async (c: Context) => {
  try {
    const { phone_number } = await c.req.json();
    let user = await UserModel.findOne({ phone_number }).exec();

    if (!user) {
      user = await UserModel.create({
        phone_number,
        role: UserRoles.User,
      });
    }

    const access_token = sign({ userId: user._id }, env.JWT_SECRET, { expiresIn: "1d" });

    return c.json({ success: true, data: { user, access_token } });
  } catch (error) {
    console.error("Login error:", error);
    return c.json({ error: "Internal server error" }, 500);
  }
};
