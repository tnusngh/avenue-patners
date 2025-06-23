import { Hono } from "hono";
import { postEventHandler } from "./handlers/post-event.handler";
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
import { postEventPromoHandler } from "./handlers/post-event-promo.handler";
import { getEventPromosHandler } from "./handlers/get-event-promos.handler";
import { patchEventPromoHandler } from "./handlers/update-event-promo.handler";
import { postVerifyEventPromoHandler } from "./handlers/post-verify-event-promo.handler";

const eventRoutes = new Hono();

eventRoutes.get("/", ...getAllEventsHandler);
eventRoutes.post("/category", ...postEventCategoryHandler);
eventRoutes.get("/category", ...getAllEventCategoriesHandler);
eventRoutes.patch("/category/:id", ...updateEventCategoryHandler);
eventRoutes.delete("/category/:id", ...deleteEventCategoryHandler);

eventRoutes.get("/slug-availability", ...getEventSlugAvailability);
eventRoutes.post("/save", ...postSaveEventHandler);
eventRoutes.get("/save", ...getSavedEventHandler);
eventRoutes.delete("/save/:slug", ...deleteSavedEventHandler);
eventRoutes.get("/:slug", ...getEventBySlugHandler);

eventRoutes.post("/", ...postEventHandler);
eventRoutes.patch("/:slug", ...updateEventHandler);
eventRoutes.delete("/:slug", ...deleteEventHandler);

eventRoutes.post("/:slug/buy/:ticketId");

eventRoutes.post("/:organizerId/promo", ...postEventPromoHandler);
eventRoutes.get("/:organizerId/promo", ...getEventPromosHandler);
eventRoutes.patch("/:organizerId/promo/:promoId", ...patchEventPromoHandler);
eventRoutes.post("/promo/verify", ...postVerifyEventPromoHandler);

export default eventRoutes;
