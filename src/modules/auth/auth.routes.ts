import { Hono } from "hono";
import { postLoginSchema, postVerifyOtpSchema } from "./auth.schema";
import { postLoginHandler, postVerifyOtpHandler } from "./auth.controller";
import { validateRequest } from "@/middleware/validate-request";

const authRouter = new Hono();

authRouter.post("/login/", validateRequest(postLoginSchema), postLoginHandler);
authRouter.post("/verify-otp/", validateRequest(postVerifyOtpSchema), postVerifyOtpHandler);

export default authRouter;
