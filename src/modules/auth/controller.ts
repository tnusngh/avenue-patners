import type { Context } from "hono";
import { sign } from "jsonwebtoken";
import { env } from "@/config/env";
import { UserModel } from "../../db/models/user";
import { createUser } from "../../db/services/user-service";

export const register = async (c: Context) => {
  try {
    const body = await c.req.json();
    const user = await createUser(body);

    const token = sign({ userId: user._id }, env.JWT_SECRET, { expiresIn: "1d" });
    return c.json({ data: { user, token } }, 201);
  } catch (error) {
    return c.json({ error: "Failed to create user" }, 500);
  }
};

export const login = async (c: Context) => {
  try {
    const { email, password } = await c.req.json();
    const user = await UserModel.findOne({ email });

    if (!user) {
      return c.json({ error: "User not found" }, 404);
    }

    // In real app, use proper password hashing
    if (user.password !== password) {
      return c.json({ error: "Invalid credentials" }, 401);
    }

    const token = sign({ userId: user._id }, env.JWT_SECRET, { expiresIn: "1d" });
    return c.json({ data: { user, token } });
  } catch (error) {
    return c.json({ error: "Login failed" }, 500);
  }
};

export const getProfile = async (c: Context) => {
  try {
    const userId = c.get("user").userId;
    const user = await UserModel.findById(userId);

    if (!user) {
      return c.json({ error: "User not found" }, 404);
    }

    return c.json({ data: user });
  } catch (error) {
    return c.json({ error: "Failed to get profile" }, 500);
  }
};
