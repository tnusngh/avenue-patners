import { Hono } from "hono";
import { authMiddleware, validateRequestMiddleware } from "@/middlewares";
import { postOnboardingSchema } from "./organizer.schema";
import { postOnboardingHandler } from "./organizer.controller";

const organizerRouter = new Hono();

organizerRouter.post(
  "/onboard",
  authMiddleware,
  validateRequestMiddleware(postOnboardingSchema),
  postOnboardingHandler,
);

export default organizerRouter;
