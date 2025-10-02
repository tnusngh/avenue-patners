import { Hono } from "hono";
import { postChangeUserRoleHandler } from "@/modules/admin/handlers/post-change-user-role.handler";
import { postSeedPermissionsHandler } from "@/modules/admin/handlers/post-seed-permissions.handler";
import { postSeedOrganizerRolesHandler } from "@/modules/admin/handlers/post-seed-organizer-roles.handler";
import { getSyncStripeCardDetailsHandler } from "./handlers/get-sync-stripe-card-details.handler";
import { getCalculateStatsHandler } from "./handlers/get-calculate-stats.handler";
import { getCalculateOrganizerShareWithoutPromoHandler } from "./handlers/get-calculate-organizer-share-without-promo.handler";
import { getCalculateEventCheckinsHandler } from "./handlers/get-calculate-event-checkins.handler";
import { getSyncOrganizerCustomersHandler } from "./handlers/get-sync-organizer-customers.handler";
import { getCreateTicketQrsHandler } from "./handlers/get-create-ticket-qrs.handler";

const adminRoutes = new Hono();

// All admin routes require super admin permissions
adminRoutes.post("/change-user-role", ...postChangeUserRoleHandler);
adminRoutes.post("/seed-permissions", ...postSeedPermissionsHandler);
adminRoutes.post("/seed-organizer-roles", ...postSeedOrganizerRolesHandler);
adminRoutes.get("/sync-stripe-card-details", ...getSyncStripeCardDetailsHandler);
adminRoutes.get("/calculate-organizer-stats", ...getCalculateStatsHandler);
adminRoutes.get(
  "/calculate-organizer-share-without-promo",
  ...getCalculateOrganizerShareWithoutPromoHandler,
);
adminRoutes.get("/calculate-event-checkins", ...getCalculateEventCheckinsHandler);
adminRoutes.get("/sync-organizer-customers", ...getSyncOrganizerCustomersHandler);
adminRoutes.get("/create-ticket-qrs", ...getCreateTicketQrsHandler);

export default adminRoutes;
