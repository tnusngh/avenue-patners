import { Hono } from "hono";
import { postOrganizerOnboardingHandler } from "./handlers/post-organizer-onboarding.handler";

const organizerRouter = new Hono();

organizerRouter.post("/onboard", ...postOrganizerOnboardingHandler);

export default organizerRouter;
