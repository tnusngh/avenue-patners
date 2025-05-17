import { Hono } from "hono";
import { postOrganizerOnboardingHandler, getOrganizerBySlugHandler } from "./handlers";

const organizerRouter = new Hono();

organizerRouter.post("/onboard", ...postOrganizerOnboardingHandler);
organizerRouter.get("/:slug", ...getOrganizerBySlugHandler);

export default organizerRouter;
