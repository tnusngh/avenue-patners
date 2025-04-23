import { Hono } from "hono";
import { postLoginSchema, postRefreshTokenSchema, postVerifyOtpSchema } from "./auth.schema";
import { postLoginHandler, postRefreshTokenHandler, postVerifyOtpHandler } from "./auth.controller";
import { validateRequest } from "@/middleware/validate-request";

const authRouter = new Hono();

authRouter.post("/login/", validateRequest(postLoginSchema), postLoginHandler);
authRouter.post("/verify-otp/", validateRequest(postVerifyOtpSchema), postVerifyOtpHandler);
authRouter.post(
  "/refresh-token/",
  validateRequest(postRefreshTokenSchema),
  postRefreshTokenHandler,
);

export default authRouter;
