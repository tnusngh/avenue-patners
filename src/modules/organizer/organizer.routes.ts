import { Hono } from "hono";
import { authMiddleware, validateRequestMiddleware } from "@/middlewares";
import { postOnboardingSchema } from "./organizer.schema";
import { postOnboardingHandler, postVerifyOnboardingHandler } from "./organizer.controller";

const organizerRouter = new Hono();

organizerRouter.post(
  "/onboard",
  authMiddleware,
  validateRequestMiddleware(postOnboardingSchema),
  postOnboardingHandler,
);

// TODO: Add Stripe Webhook
// Context: https://chatgpt.com/share/68100351-25ac-8006-968a-784d6add7904
organizerRouter.post("verify-onboarding", postVerifyOnboardingHandler);

export default organizerRouter;
