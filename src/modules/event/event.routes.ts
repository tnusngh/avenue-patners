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
  createOrganizerIdExtractor,
  createOrganizerIdFromEventExtractor,
  createEventIdExtractor,
} from "@/middlewares/enforce-permission.middleware";
import { enforceAuthMiddleware } from "@/middlewares/enforce-auth-middleware";
import { getUserMiddleware } from "@/middlewares";

const eventRoutes = new Hono();

// Public routes - no protection needed
eventRoutes.get("/", ...getAllEventsHandler);
eventRoutes.get("/slug-availability", ...getEventSlugAvailability);
eventRoutes.get("/:slug", ...getEventBySlugHandler);
eventRoutes.post("/promo/verify", ...postVerifyEventPromoHandler);

// Category management routes - require admin or event management permissions
eventRoutes.post(
  "/:organizerId/category",
  PermissionGuards.custom("events.categories.create", {
    getOrganizerId: createOrganizerIdExtractor("params", "organizerId"),
  }),
  ...postEventCategoryHandler,
);

eventRoutes.get("/category", ...getAllEventCategoriesHandler); // Public

eventRoutes.patch(
  "/:organizerId/category/:id",
  PermissionGuards.custom("events.categories.update", {
    getOrganizerId: createOrganizerIdExtractor("params"),
  }),
  ...updateEventCategoryHandler,
);

eventRoutes.delete(
  "/:organizerId/category/:id",
  PermissionGuards.custom("events.categories.delete", {
    getOrganizerId: createOrganizerIdExtractor("params"),
  }),
  ...deleteEventCategoryHandler,
);

// User-specific saved events - require authentication
eventRoutes.post("/save", ...postSaveEventHandler); // Will check user ownership in handler
eventRoutes.get("/save", ...getSavedEventHandler); // Will check user ownership in handler
eventRoutes.delete("/save/:slug", ...deleteSavedEventHandler); // Will check user ownership in handler

// Event CRUD operations - require event management permissions
eventRoutes.post(
  "/",
  getUserMiddleware,
  enforceAuthMiddleware,
  PermissionGuards.events.create({
    getOrganizerId: createOrganizerIdExtractor("body"),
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

eventRoutes.post("/:slug/buy/:ticketId"); // Ticket purchase - public but will have its own validation

export default eventRoutes;
