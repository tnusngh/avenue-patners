import { Hono } from "hono";
import { authMiddleware, validateRequest } from "@/middlewares";
import { postOnboardingSchema } from "./organizer.schema";
import { postOnboardingHandler } from "./organizer.controller";

const organizerRouter = new Hono();

organizerRouter.post(
  "/onboard/",
  authMiddleware,
  validateRequest(postOnboardingSchema),
  postOnboardingHandler,
);

export default organizerRouter;
