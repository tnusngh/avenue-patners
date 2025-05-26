import { Hono } from "hono";
import { postOrganizerOnboardingHandler, getOrganizerBySlugHandler } from "./handlers";
import { getOrganizerEventsHandler } from "@/modules/organizer/handlers/get-organizer-events.handler";
import { getOrganizerSalesHandler } from "@/modules/organizer/handlers/get-organizer-sales.handler";

const organizerRouter = new Hono();

organizerRouter.post("/onboard", ...postOrganizerOnboardingHandler);
organizerRouter.get("/:slug", ...getOrganizerBySlugHandler);
organizerRouter.get("/:organizerId/events", ...getOrganizerEventsHandler);
organizerRouter.get("/:organizerId/sales", ...getOrganizerSalesHandler);

export default organizerRouter;
