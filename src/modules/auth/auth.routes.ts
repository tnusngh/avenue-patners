import { Hono } from "hono";
import { postLoginSchema, postRefreshTokenSchema, postVerifyOtpSchema } from "./auth.schema";
import { postLoginHandler, postRefreshTokenHandler, postVerifyOtpHandler } from "./auth.controller";
import { validateRequestMiddleware } from "@/middlewares";

const authRouter = new Hono();

authRouter.post("/login", validateRequestMiddleware(postLoginSchema), postLoginHandler);
authRouter.post(
  "/verify-otp",
  validateRequestMiddleware(postVerifyOtpSchema),
  postVerifyOtpHandler,
);
authRouter.post(
  "/refresh-token",
  validateRequestMiddleware(postRefreshTokenSchema),
  postRefreshTokenHandler,
);

export default authRouter;
