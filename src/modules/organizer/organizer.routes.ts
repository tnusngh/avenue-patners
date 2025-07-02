import { Hono } from "hono";
import { postOrganizerOnboardingHandler, getOrganizerBySlugHandler } from "./handlers";
import { getAllOrganizerEventsHandler } from "@/modules/organizer/handlers/events/get-all-organizer-events.handler";
import { getOrganizerSalesHandler } from "@/modules/organizer/handlers/get-organizer-sales.handler";
import { getOrganizerEventHandler } from "@/modules/organizer/handlers/events/get-organizer-event.handler";
import { getOrganizerEventSalesHandler } from "@/modules/organizer/handlers/events/get-organizer-event-sales.handler";
import { getOrganizerEventTicketsHandler } from "@/modules/organizer/handlers/events/get-organizer-event-tickets.handler";
import { getOrganizerBasicStats } from "@/modules/organizer/handlers/get-organizer-basic-stats";
import { getOrganizerPayoutsHandler } from "@/modules/organizer/handlers/wallet/get-organizer-payouts-handler";
import { getOrganizerWalletStats } from "@/modules/organizer/handlers/wallet/get-organizer-wallet-stats";
import { getOrganizerCustomersHandler } from "@/modules/organizer/handlers/customers/get-organizer-customers.handler";
import { postOrganizerRestrictCustomer } from "@/modules/organizer/handlers/customers/post-organizer-restrict-customer";
import { getOrganizerCustomerPurchaseHistory } from "@/modules/organizer/handlers/customers/get-organizer-customer-purchase-history";
import { getOrganizerProfileHandler } from "@/modules/organizer/handlers/profile/get-organizer-profile.handler";
import { updateOrganizerProfileHandler } from "@/modules/organizer/handlers/profile/update-organizer-profile.handler";
import { getOrganizerSlugAvailability } from "@/modules/organizer/handlers/get-organizer-slug-availability";
import { getOrganizerEventSalesStatsHandler } from "@/modules/organizer/handlers/events/get-organizer-event-sales-stats.handler";
import { postOrganizerEventAnalytics } from "@/modules/organizer/handlers/analytics/post-organizer-event-analytics";
import { updateEventTicketQuantityHandler } from "@/modules/organizer/handlers/events/update-event-ticket-quantity.handler";
import { postOrganizerEventCheckinHandler } from "@/modules/organizer/handlers/events/post-organizer-event-checkin.handler";
import { postOrganizerEventCompTicketHandler } from "@/modules/organizer/handlers/events/post-organizer-event-comp-ticket.handler";
import { postOrganizerEventPromoHandler } from "@/modules/organizer/handlers/events/post-organizer-event-promo.handler";
import { updateOrganizerEventPromo } from "@/modules/organizer/handlers/events/update-organizer-event-promo.handler";
import { getOrganizerEventPromoHandler } from "./handlers/events/get-organizer-event-promo";
import { assignRolesHandler } from "./handlers/team/assign-roles.handler";
import { getAllPermissionsHandler } from "./handlers/team/get-all-permissions.handler";
import { getOrganizerRolesHandler } from "./handlers/team/get-organizer-roles.handler";
import { createRoleHandler } from "./handlers/team/create-role.handler";
import { updateRoleHandler } from "./handlers/team/update-role.handler";
import { deleteRoleHandler } from "./handlers/team/delete-role.handler";
import { getRoleDetailsHandler } from "./handlers/team/get-role-details.handler";
import { getTeamMembersHandler } from "./handlers/team/get-team-members.handler";
// New RBAC handlers
import { removeRoleAssignmentHandler } from "./handlers/team/remove-role-assignment.handler";
import { getUserRolesHandler } from "./handlers/team/get-user-roles.handler";
import { removeTeamMemberHandler } from "./handlers/team/remove-team-member.handler";
import { getUserPermissionsHandler } from "./handlers/team/get-user-permissions.handler";
import { seedDefaultRolesHandler } from "./handlers/team/seed-default-roles.handler";
import { getAuditLogHandler } from "./handlers/team/get-audit-log.handler";
import { enforcePermissionMiddleware } from "@/middlewares/enforce-permission.middleware";

const organizerRouter = new Hono();

// Public routes - no protection needed
organizerRouter.post("/onboard", ...postOrganizerOnboardingHandler);
organizerRouter.get("/slug-availability", ...getOrganizerSlugAvailability);
organizerRouter.get("/:slug", ...getOrganizerBySlugHandler);

// Basic stats - require read access
organizerRouter.get(
  "/:organizerId/basic-stats", 
  enforcePermissionMiddleware("organizer.stats.read", {
    getOrganizerId: (c) => c.req.param("organizerId"),
  }),
  ...getOrganizerBasicStats
);

// Event management routes
organizerRouter.get(
  "/:organizerId/events", 
  enforcePermissionMiddleware("events.read", {
    getOrganizerId: (c) => c.req.param("organizerId"),
  }),
  ...getAllOrganizerEventsHandler
);

organizerRouter.post(
  "/:organizerId/events/checkin", 
  enforcePermissionMiddleware("events.checkin", {
    getOrganizerId: (c) => c.req.param("organizerId"),
  }),
  ...postOrganizerEventCheckinHandler
);

organizerRouter.post(
  "/:organizerId/events/comp-ticket", 
  enforcePermissionMiddleware("events.tickets.comp", {
    getOrganizerId: (c) => c.req.param("organizerId"),
  }),
  ...postOrganizerEventCompTicketHandler
);

organizerRouter.get(
  "/:organizerId/events/:eventId", 
  enforcePermissionMiddleware("events.read", {
    getOrganizerId: (c) => c.req.param("organizerId"),
    getEventId: (c) => c.req.param("eventId"),
  }),
  ...getOrganizerEventHandler
);
// Promo code management
organizerRouter.post(
  "/:organizerId/events/:eventId/promos", 
  enforcePermissionMiddleware("events.promos.create", {
    getOrganizerId: (c) => c.req.param("organizerId"),
    getEventId: (c) => c.req.param("eventId"),
  }),
  ...postOrganizerEventPromoHandler
);
organizerRouter.get(
  "/:organizerId/events/:eventId/promos", 
  enforcePermissionMiddleware("events.promos.read", {
    getOrganizerId: (c) => c.req.param("organizerId"),
    getEventId: (c) => c.req.param("eventId"),
  }),
  ...getOrganizerEventPromoHandler
);
organizerRouter.patch(
  "/:organizerId/events/:eventId/promos/:promoId",
  enforcePermissionMiddleware("events.promos.update", {
    getOrganizerId: (c) => c.req.param("organizerId"),
    getEventId: (c) => c.req.param("eventId"),
  }),
  ...updateOrganizerEventPromo,
);
// Sales and financial data - require high-level permissions
organizerRouter.get(
  "/:organizerId/events/:eventId/sales", 
  enforcePermissionMiddleware("sales.read", {
    getOrganizerId: (c) => c.req.param("organizerId"),
    getEventId: (c) => c.req.param("eventId"),
  }),
  ...getOrganizerEventSalesHandler
);
organizerRouter.get(
  "/:organizerId/events/:eventId/sales/basic-stats",
  enforcePermissionMiddleware("sales.read", {
    getOrganizerId: (c) => c.req.param("organizerId"),
    getEventId: (c) => c.req.param("eventId"),
  }),
  ...getOrganizerEventSalesStatsHandler,
);
// Ticket management
organizerRouter.get(
  "/:organizerId/events/:eventId/tickets", 
  enforcePermissionMiddleware("events.tickets.read", {
    getOrganizerId: (c) => c.req.param("organizerId"),
    getEventId: (c) => c.req.param("eventId"),
  }),
  ...getOrganizerEventTicketsHandler
);
organizerRouter.patch(
  "/:organizerId/events/:eventId/tickets/update-quantity",
  enforcePermissionMiddleware("events.tickets.update", {
    getOrganizerId: (c) => c.req.param("organizerId"),
    getEventId: (c) => c.req.param("eventId"),
  }),
  ...updateEventTicketQuantityHandler,
);
// Global organizer sales and financial data
organizerRouter.get(
  "/:organizerId/sales", 
  enforcePermissionMiddleware("sales.read", {
    getOrganizerId: (c) => c.req.param("organizerId"),
  }),
  ...getOrganizerSalesHandler
);

// Wallet and payout information - highly sensitive
organizerRouter.get(
  "/:organizerId/wallet/payouts", 
  enforcePermissionMiddleware("payments.payouts", {
    getOrganizerId: (c) => c.req.param("organizerId"),
  }),
  ...getOrganizerPayoutsHandler
);
organizerRouter.get(
  "/:organizerId/wallet/basic-stats", 
  enforcePermissionMiddleware("payments.payouts", {
    getOrganizerId: (c) => c.req.param("organizerId"),
  }),
  ...getOrganizerWalletStats
);
// Customer management
organizerRouter.get(
  "/:organizerId/customers", 
  enforcePermissionMiddleware("customers.read", {
    getOrganizerId: (c) => c.req.param("organizerId"),
  }),
  ...getOrganizerCustomersHandler
);
organizerRouter.post(
  "/:organizerId/customers/restrict", 
  enforcePermissionMiddleware("customers.restrict", {
    getOrganizerId: (c) => c.req.param("organizerId"),
  }),
  ...postOrganizerRestrictCustomer
);
organizerRouter.get(
  "/:organizerId/customers/:customerId/purchase-history",
  enforcePermissionMiddleware("customers.read", {
    getOrganizerId: (c) => c.req.param("organizerId"),
  }),
  ...getOrganizerCustomerPurchaseHistory,
);
// Profile management
organizerRouter.get(
  "/:organizerId/profile", 
  enforcePermissionMiddleware("organizer.profile.read", {
    getOrganizerId: (c) => c.req.param("organizerId"),
  }),
  ...getOrganizerProfileHandler
);
organizerRouter.patch(
  "/:organizerId/profile", 
  enforcePermissionMiddleware("organizer.profile.update", {
    getOrganizerId: (c) => c.req.param("organizerId"),
  }),
  ...updateOrganizerProfileHandler
);

// Analytics
organizerRouter.post(
  "/:organizerId/analytics/events", 
  enforcePermissionMiddleware("analytics.read", {
    getOrganizerId: (c) => c.req.param("organizerId"),
  }),
  ...postOrganizerEventAnalytics
);
organizerRouter.post("/team/assign-roles", ...assignRolesHandler);
organizerRouter.get("/team/permissions", ...getAllPermissionsHandler);
organizerRouter.get("/team/roles", ...getOrganizerRolesHandler);
organizerRouter.post("/team/roles", ...createRoleHandler);
organizerRouter.put("/team/roles/:roleId", ...updateRoleHandler);
organizerRouter.delete("/team/roles/:roleId", ...deleteRoleHandler);
organizerRouter.get("/team/roles/:roleId", ...getRoleDetailsHandler);
organizerRouter.get("/team/members", ...getTeamMembersHandler);

// New RBAC endpoints
organizerRouter.delete("/team/assign-roles", ...removeRoleAssignmentHandler);
organizerRouter.get("/team/user-roles", ...getUserRolesHandler);
organizerRouter.delete("/team/members/:userId", ...removeTeamMemberHandler);
organizerRouter.get("/team/user-permissions", ...getUserPermissionsHandler);
organizerRouter.post("/team/seed-default-roles", ...seedDefaultRolesHandler);
organizerRouter.get("/team/audit-log", ...getAuditLogHandler);

export default organizerRouter;
