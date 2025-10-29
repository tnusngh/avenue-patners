import { Hono } from "hono";
import { postEventHandler } from "./handlers/post-event.handler";
import { postEventDraftHandler } from "./handlers/post-event-draft.handler";
import { getAllEventsHandler } from "./handlers/get-all-events.handler";
import { getEventBySlugHandler } from "./handlers/get-event-by-slug.handler";
import { updateEventHandler } from "./handlers/update-event.handler";
import { deleteEventHandler } from "./handlers/delete-event.handler";
import { getEventSlugAvailability } from "./handlers/get-event-slug-availability";
import { postEventCategoryHandler } from "./handlers/post-event-category.handler";
import { getAllEventCategoriesHandler } from "@/modules/event/handlers/get-all-event-categories.handler";
import { updateEventCategoryHandler } from "@/modules/event/handlers/update-event-category.handler";
import { deleteEventCategoryHandler } from "@/modules/event/handlers/delete-event-category.handler";
import { postSaveEventHandler } from "./handlers/post-save-event.handler";
import { getSavedEventHandler } from "./handlers/get-saved-event.handler";
import { deleteSavedEventHandler } from "./handlers/delete-saved-event.handler";
import { postVerifyEventPromoHandler } from "./handlers/post-verify-event-promo.handler";
import { deleteEventLineupHandler } from "./handlers/delete-event-lineup.handler";
import { deleteEventAttachmentHandler } from "./handlers/delete-event-attachment.handler";
import { getEventStatsHandler } from "./handlers/get-event-stats.handler";
import { duplicateEventHandler } from "./handlers/duplicate-event.handler";
import { deleteDraftEventHandler } from "@/modules/event/handlers/delete-draft-event.handler";

const eventRoutes = new Hono();

// NOTE - In caase one of these api's stop working try replacing the position of the routes like maybe move the getAllEventsHandler to the bottom or top of the list
// This is a workaround for the Hono router not being able to handle multiple routes with the same path
// This is a temporary solution, we will need to refactor the routes in the future
// This is because Hono uses a simple string matching for routes and does not support route parameters in the same way as Express or other frameworks
eventRoutes.get("/", ...getAllEventsHandler);
eventRoutes.get("/slug-availability", ...getEventSlugAvailability);
eventRoutes.post("/category", ...postEventCategoryHandler);
eventRoutes.get("/category", ...getAllEventCategoriesHandler);
eventRoutes.patch("/category/:id", ...updateEventCategoryHandler);
eventRoutes.delete("/category/:id", ...deleteEventCategoryHandler);
eventRoutes.post("/lineup/delete", ...deleteEventLineupHandler);
eventRoutes.post("/attachment/delete", ...deleteEventAttachmentHandler);

eventRoutes.post("/save", ...postSaveEventHandler);
eventRoutes.get("/save", ...getSavedEventHandler);
eventRoutes.delete("/save/:slug", ...deleteSavedEventHandler);
eventRoutes.get("/:slug", ...getEventBySlugHandler);

eventRoutes.post("/", ...postEventHandler);
eventRoutes.post("/draft", ...postEventDraftHandler);
eventRoutes.delete("/draft/delete", ...deleteDraftEventHandler);
eventRoutes.post("/duplicate", ...duplicateEventHandler);
eventRoutes.patch("/:slug", ...updateEventHandler);
eventRoutes.delete("/:slug", ...deleteEventHandler);

eventRoutes.post("/:slug/buy/:ticketId");
eventRoutes.post("/promo/verify", ...postVerifyEventPromoHandler);

eventRoutes.post("/stats", ...getEventStatsHandler);

export default eventRoutes;
