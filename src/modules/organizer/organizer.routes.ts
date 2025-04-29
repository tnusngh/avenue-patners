import { Hono } from "hono";
import { postOrganizerOnboardingHandler } from "./handlers/post-organizer-onboarding.handler";
import { postVerifyOrganizerOnboardingHandler } from "./handlers/post-organizer-verify-onboarding.handler";

const organizerRouter = new Hono();

organizerRouter.post("/onboard", ...postOrganizerOnboardingHandler);

// TODO: Add Stripe Webhook
// Context: https://chatgpt.com/share/68100351-25ac-8006-968a-784d6add7904
organizerRouter.post("verify-onboarding", ...postVerifyOrganizerOnboardingHandler);

export default organizerRouter;
