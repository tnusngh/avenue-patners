import { getOrganizerEventCustomersHandler } from "@/modules/organizer/handlers/events/get-organizer-event-customers.handler";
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
import { updateTeamMemberHandler } from "./handlers/team/update-team-member.handler";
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
import { updateDefaultRolesHandler } from "./handlers/team/update-default-roles.handler";
import { getAuditLogHandler } from "./handlers/team/get-audit-log.handler";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";
import { postOrganizerEventTransactionRefundHandler } from "./handlers/events/post-organizer-event-transaction-refund.handler";
import { postOrganizerContactListHandler } from "./handlers/marketing/post-organizer-contact-list";
import { getAllOrganizerMarketingList } from "./handlers/marketing/get-all-organizer-contact-list";
import { getOrganizerContactList } from "./handlers/marketing/get-organizer-contact-list";
import { patchOrganizerContactListHandler } from "./handlers/marketing/patch-organizer-contact-list";
import { postOrganizerContactListAddContactsHandler } from "./handlers/marketing/post-organizer-contact-list-add-contacts";
import { deleteOrganizerContactListContactsHandler } from "./handlers/marketing/delete-organizer-contact-list-contacts";
import { postOrganizerCampaignHandler } from "./handlers/marketing/post-organizer-campaign.handler";
import { getAllOrganizerCampaignsHandler } from "./handlers/marketing/get-all-organizer-campaigns.handler";
import { getOrganizerCampaignHandler } from "./handlers/marketing/get-organizer-campaign.handler";
import { patchOrganizerCampaignHandler } from "./handlers/marketing/patch-organizer-campaign.handler";
import { deleteOrganizerCampaignHandler } from "./handlers/marketing/delete-organizer-campaign.handler";
import { postTriggerMarketingCampaignHandler } from "./handlers/marketing/post-trigger-marketing-campaign";
import { postOrganizerCampaignUnsubscribeHandler } from "./handlers/marketing/post-organizer-campaign-unsubscribe.handler";
import { getOrganizerRevenueAnalyticsHandler } from "./handlers/analytics/get-organizer-revenue-analytics";
import { getOrganizerBankAccountUpdateLinkHandler } from "./handlers/profile/get-organizer-profile.handler";
import { postOrganizerEventWalkinTicketHandler } from "./handlers/events/post-organizer-event-walkin-ticket.handler";
import { createUserHandler } from "./handlers/team/create-user.handler";
import { addTeamMemberHandler } from "./handlers/team/add-team-member.handler";

const organizerRouter = new Hono();

// Add event customers route after router declaration
organizerRouter.get(
  "/:organizerId/events/:eventId/customers",
  PermissionGuards.events.read(),
  ...getOrganizerEventCustomersHandler,
);

// Public routes - no protection needed
organizerRouter.post("/onboard", ...postOrganizerOnboardingHandler);
organizerRouter.get("/slug-availability", ...getOrganizerSlugAvailability);
organizerRouter.get("/:slug", ...getOrganizerBySlugHandler);

// Basic stats - require read access
organizerRouter.get(
  "/:organizerId/basic-stats",
  PermissionGuards.organizer.statsRead(),
  ...getOrganizerBasicStats,
);

// Event management routes
organizerRouter.get(
  "/:organizerId/events",
  PermissionGuards.events.read(),
  ...getAllOrganizerEventsHandler,
);

organizerRouter.post(
  "/:organizerId/events/checkin",
  PermissionGuards.events.checkin(),
  ...postOrganizerEventCheckinHandler,
);

organizerRouter.post(
  "/:organizerId/events/walkin-ticket",
  ...postOrganizerEventWalkinTicketHandler,
);

organizerRouter.post(
  "/:organizerId/events/comp-ticket",
  PermissionGuards.events.tickets.comp(),
  ...postOrganizerEventCompTicketHandler,
);

organizerRouter.get(
  "/:organizerId/events/:eventId",
  PermissionGuards.events.read(),
  ...getOrganizerEventHandler,
);
// Promo code management
organizerRouter.post(
  "/:organizerId/events/:eventId/promos",
  PermissionGuards.events.promos.create(),
  ...postOrganizerEventPromoHandler,
);
organizerRouter.get(
  "/:organizerId/events/:eventId/promos",
  PermissionGuards.events.promos.read(),
  ...getOrganizerEventPromoHandler,
);
organizerRouter.patch(
  "/:organizerId/events/:eventId/promos/:promoId",
  PermissionGuards.events.promos.update(),
  ...updateOrganizerEventPromo,
);
organizerRouter.get("/:organizerId/events/:eventId/sales", ...getOrganizerEventSalesHandler);
organizerRouter.post(
  "/:organizerId/events/:eventId/refund",
  ...postOrganizerEventTransactionRefundHandler,
);
organizerRouter.get(
  "/:organizerId/events/:eventId/sales/basic-stats",
  PermissionGuards.sales.read(),
  ...getOrganizerEventSalesStatsHandler,
);
// Ticket management
organizerRouter.get(
  "/:organizerId/events/:eventId/tickets",
  PermissionGuards.events.tickets.read(),
  ...getOrganizerEventTicketsHandler,
);
organizerRouter.patch(
  "/:organizerId/events/:eventId/tickets/update-quantity",
  PermissionGuards.events.tickets.update(),
  ...updateEventTicketQuantityHandler,
);
// Global organizer sales and financial data
organizerRouter.get(
  "/:organizerId/sales",
  PermissionGuards.sales.read(),
  ...getOrganizerSalesHandler,
);

// Wallet and payout information - highly sensitive
organizerRouter.get(
  "/:organizerId/wallet/payouts",
  PermissionGuards.payments.payouts(),
  ...getOrganizerPayoutsHandler,
);
organizerRouter.get(
  "/:organizerId/wallet/basic-stats",
  PermissionGuards.payments.payouts(),
  ...getOrganizerWalletStats,
);
// Customer management
organizerRouter.get(
  "/:organizerId/customers",
  PermissionGuards.customers.read(),
  ...getOrganizerCustomersHandler,
);
organizerRouter.post(
  "/:organizerId/customers/restrict",
  PermissionGuards.customers.restrict(),
  ...postOrganizerRestrictCustomer,
);
organizerRouter.get(
  "/:organizerId/customers/:customerId/purchase-history",
  PermissionGuards.customers.read(),
  ...getOrganizerCustomerPurchaseHistory,
);
// Profile management
organizerRouter.get(
  "/:organizerId/profile",
  PermissionGuards.organizer.profileRead(),
  ...getOrganizerProfileHandler,
);
organizerRouter.patch(
  "/:organizerId/profile",
  PermissionGuards.organizer.profileUpdate(),
  ...updateOrganizerProfileHandler,
);
organizerRouter.post(
  "/:organizerId/bank-account-update-link",
  PermissionGuards.payments.payouts(),
  ...getOrganizerBankAccountUpdateLinkHandler,
);

// Analytics
organizerRouter.post(
  "/:organizerId/analytics/events",
  PermissionGuards.analytics.read(),
  ...postOrganizerEventAnalytics,
);
organizerRouter.get(
  "/:organizerId/analytics/revenue",
  PermissionGuards.analytics.read(),
  ...getOrganizerRevenueAnalyticsHandler,
);

organizerRouter.post("/:organizerId/marketing/contact-list", ...postOrganizerContactListHandler);
organizerRouter.get("/:organizerId/marketing/contact-list", ...getAllOrganizerMarketingList);
organizerRouter.get(
  "/:organizerId/marketing/contact-list/:contactListId",
  ...getOrganizerContactList,
);
organizerRouter.patch(
  "/:organizerId/marketing/contact-list/:contactListId",
  ...patchOrganizerContactListHandler,
);
organizerRouter.post(
  "/:organizerId/marketing/contact-list/:contactListId/contacts",
  ...postOrganizerContactListAddContactsHandler,
);
organizerRouter.delete(
  "/:organizerId/marketing/contact-list/:contactListId/contacts",
  ...deleteOrganizerContactListContactsHandler,
);
organizerRouter.post("/:organizerId/marketing/campaign", ...postOrganizerCampaignHandler);
organizerRouter.get("/:organizerId/marketing/campaign", ...getAllOrganizerCampaignsHandler);
organizerRouter.get("/:organizerId/marketing/campaign/:campaignId", ...getOrganizerCampaignHandler);
organizerRouter.patch(
  "/:organizerId/marketing/campaign/:campaignId",
  ...patchOrganizerCampaignHandler,
);
organizerRouter.delete(
  "/:organizerId/marketing/campaign/:campaignId",
  ...deleteOrganizerCampaignHandler,
);
organizerRouter.post(
  "/:organizerId/marketing/campaign/trigger",
  ...postTriggerMarketingCampaignHandler,
);
organizerRouter.post(
  "/:organizerId/marketing/unsubscribe",
  ...postOrganizerCampaignUnsubscribeHandler,
);

// Team management routes - require team management permissions

organizerRouter.post(
  "/:organizerId/team/members",
  PermissionGuards.team.manage(),
  ...createUserHandler,
);

organizerRouter.post(
  "/:organizerId/team/assign-roles",
  PermissionGuards.team.manage(),
  ...assignRolesHandler,
);

organizerRouter.get(
  "/:organizerId/team/permissions",
  PermissionGuards.team.read(),
  ...getAllPermissionsHandler,
);

organizerRouter.get(
  "/:organizerId/team/roles",
  PermissionGuards.team.read(),
  ...getOrganizerRolesHandler,
);

organizerRouter.post("/:organizerId/team/roles", ...createRoleHandler);

organizerRouter.put(
  "/:organizerId/team/roles/:roleId",
  PermissionGuards.team.manage(),
  ...updateRoleHandler,
);

organizerRouter.delete(
  "/:organizerId/team/roles/:roleId",
  PermissionGuards.team.manage(),
  ...deleteRoleHandler,
);

organizerRouter.get(
  "/:organizerId/team/roles/:roleId",
  PermissionGuards.team.read(),
  ...getRoleDetailsHandler,
);

organizerRouter.get(
  "/:organizerId/team/members",
  PermissionGuards.team.read(),
  ...getTeamMembersHandler,
);

organizerRouter.post(
  "/:organizerId/team/add-member",
  PermissionGuards.team.manage(),
  ...addTeamMemberHandler,
);

organizerRouter.put(
  "/:organizerId/team/members/:userId",
  PermissionGuards.team.manage(),
  ...updateTeamMemberHandler,
);

organizerRouter.post(
  "/:organizerId/team/members",
  PermissionGuards.team.manage(),
  ...createUserHandler,
);

// New RBAC endpoints
organizerRouter.delete(
  "/:organizerId/team/assign-roles",
  PermissionGuards.team.manage(),
  ...removeRoleAssignmentHandler,
);

organizerRouter.get(
  "/:organizerId/team/user-roles",
  PermissionGuards.team.read(),
  ...getUserRolesHandler,
);

organizerRouter.delete(
  "/:organizerId/team/members/:userId",
  PermissionGuards.team.manage(),
  ...removeTeamMemberHandler,
);

organizerRouter.get(
  "/:organizerId/team/user-permissions",
  PermissionGuards.team.read(),
  ...getUserPermissionsHandler,
);

organizerRouter.post(
  "/:organizerId/team/seed-default-roles",
  PermissionGuards.team.manage(),
  ...seedDefaultRolesHandler,
);

organizerRouter.post(
  "/:organizerId/team/update-default-roles",
  PermissionGuards.team.manage(),
  ...updateDefaultRolesHandler,
);

organizerRouter.get(
  "/:organizerId/team/audit-log",
  PermissionGuards.team.read(),
  ...getAuditLogHandler,
);

export default organizerRouter;
