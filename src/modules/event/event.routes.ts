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
import { postVerifyEventPromoHandler } from "./handlers/post-verify-event-promo.handler";
import {
  PermissionGuards,
  // createOrganizerIdExtractor,
  createOrganizerIdFromEventExtractor,
  createEventIdExtractor,
} from "@/middlewares/enforce-permission.middleware";
import { enforceAuthMiddleware } from "@/middlewares/enforce-auth-middleware";
import { getUserMiddleware } from "@/middlewares";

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

eventRoutes.post("/save", ...postSaveEventHandler);
eventRoutes.get("/save", ...getSavedEventHandler);
eventRoutes.delete("/save/:slug", ...deleteSavedEventHandler);
eventRoutes.get("/:slug", ...getEventBySlugHandler);

eventRoutes.post(
  "/",
  getUserMiddleware,
  enforceAuthMiddleware,
  PermissionGuards.events.create({
    getOrganizerId: (c: any) => {
      // Try to get organizerId from body, fallback to params if not present
      return c.req.valid("json")?.organizerId ?? c.req.param("organizerId");
    },
  }),
  ...postEventHandler,
);
eventRoutes.patch(
  "/:slug",
  PermissionGuards.events.update({
    getOrganizerId: createOrganizerIdFromEventExtractor("slug"),
    getEventId: createEventIdExtractor("params", "slug"),
  }),
  ...updateEventHandler,
);
eventRoutes.delete(
  "/:slug",
  PermissionGuards.events.delete({
    getOrganizerId: createOrganizerIdFromEventExtractor("slug"),
    getEventId: createEventIdExtractor("params", "slug"),
  }),
  ...deleteEventHandler,
);

eventRoutes.post("/:slug/buy/:ticketId");
eventRoutes.post("/promo/verify", ...postVerifyEventPromoHandler);

export default eventRoutes;
