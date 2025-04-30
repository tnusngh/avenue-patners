import { Hono } from "hono";
import { postOrganizerOnboardingHandler } from "./handlers/post-organizer-onboarding.handler";
import { postVerifyOrganizerOnboardingHandler } from "./handlers/post-organizer-verify-onboarding.handler";

const organizerRouter = new Hono();

organizerRouter.post("/onboard", ...postOrganizerOnboardingHandler);

// Context: https://chatgpt.com/share/68100351-25ac-8006-968a-784d6add7904
// Context: https://chatgpt.com/share/68115c84-05fc-8006-a74e-67824bb60221
// Problem Walkthrough: https://www.youtube.com/watch?v=bqKiNeJmBIk
// Working: https://www.youtube.com/watch?v=e4-WNOO_Q1Y
organizerRouter.post("verify-onboarding", ...postVerifyOrganizerOnboardingHandler);

export default organizerRouter;
