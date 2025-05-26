import { Hono } from "hono";
import { postOrganizerOnboardingHandler, getOrganizerBySlugHandler } from "./handlers";
import { getOrganizerEventsHandler } from "@/modules/organizer/handlers/get-organizer-events.handler";

const organizerRouter = new Hono();

organizerRouter.post("/onboard", ...postOrganizerOnboardingHandler);
organizerRouter.get("/:slug", ...getOrganizerBySlugHandler);
organizerRouter.get("/:organizerId/events", ...getOrganizerEventsHandler);

export default organizerRouter;
