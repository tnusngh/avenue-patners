import { sign, verify } from "jsonwebtoken";
import { env } from "@/config/env";

export interface JWTPayload {
  userId: string;
  sessionId: string;
}

export namespace JWT {
  export function signAccessToken(payload: JWTPayload) {
    return sign(payload, env.ACCESS_TOKEN_PRIVATE_KEY, {
      algorithm: "ES256",
      expiresIn: "30m",
    });
  }

  export function signRefreshToken(payload: JWTPayload) {
    return sign(payload, env.REFRESH_TOKEN_PRIVATE_KEY, {
      algorithm: "ES256",
      expiresIn: "30d",
    });
  }

  export function verifyAccessToken(token: string) {
    try {
      return verify(token, env.ACCESS_TOKEN_PUBLIC_KEY, {
        algorithms: ["ES256"],
      }) as JWTPayload;
    } catch (error) {
      return null;
    }
  }

  export function verifyRefreshToken(token: string) {
    try {
      return verify(token, env.REFRESH_TOKEN_PUBLIC_KEY, {
        algorithms: ["ES256"],
      }) as JWTPayload;
    } catch (error) {
      return null;
    }
  }
}
