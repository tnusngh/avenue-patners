import { Hono } from "hono";
import { postEventHandler } from "./handlers/post-event.handler";
import { getAllEventsHandler } from "./handlers/get-all-events.handler";
import { getEventBySlugHandler } from "./handlers/get-event-by-slug.handler";
import { updateEventHandler } from "./handlers/update-event.handler";
import { deleteEventHandler } from "./handlers/delete-event.handler";

const eventRoutes = new Hono();

eventRoutes.get("/", ...getAllEventsHandler);
eventRoutes.get("/:slug", ...getEventBySlugHandler);

eventRoutes.post("/", ...postEventHandler);
eventRoutes.patch("/:slug", ...updateEventHandler);
eventRoutes.delete("/:slug", ...deleteEventHandler);

export default eventRoutes;
