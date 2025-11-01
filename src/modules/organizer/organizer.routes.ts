import { getOrganizerEventCustomersHandler } from "@/modules/organizer/handlers/events/get-organizer-event-customers.handler";
import { Hono } from "hono";
import {
  postOrganizerOnboardingHandler,
  getOrganizerBySlugHandler,
  getOrganizerFrontendConfigHandler,
} from "./handlers";
import { getAllOrganizerEventsHandler } from "@/modules/organizer/handlers/events/get-all-organizer-events.handler";
import { getOrganizerSalesHandler } from "@/modules/organizer/handlers/get-organizer-sales.handler";
import { getOrganizerEventHandler } from "@/modules/organizer/handlers/events/get-organizer-event.handler";
import { getOrganizerEventSalesHandler } from "@/modules/organizer/handlers/events/get-organizer-event-sales.handler";
import { getOrganizerEventTicketsHandler } from "@/modules/organizer/handlers/events/get-organizer-event-tickets.handler";
import { getOrganizerBasicStats } from "@/modules/organizer/handlers/get-organizer-basic-stats";
import { getOrganizerPayoutsHandler } from "@/modules/organizer/handlers/wallet/get-organizer-payouts-handler";
import { getOrganizerWalletStats } from "@/modules/organizer/handlers/wallet/get-organizer-wallet-stats";
import { getOrganizerPayoutSchedules } from "@/modules/organizer/handlers/wallet/get-organizer-payout-schedules";
import { getOrganizerCustomersHandler } from "@/modules/organizer/handlers/customers/get-organizer-customers.handler";
import { postOrganizerRestrictCustomer } from "@/modules/organizer/handlers/customers/post-organizer-restrict-customer";
import { getOrganizerCustomerPurchaseHistory } from "@/modules/organizer/handlers/customers/get-organizer-customer-purchase-history";
import { getOrganizerAbandonedCartCustomersHandler } from "@/modules/organizer/handlers/customers/get-organizer-abandoned-cart-customers.handler";
import { getOrganizerProfileHandler } from "@/modules/organizer/handlers/profile/get-organizer-profile.handler";
import { updateOrganizerProfileHandler } from "@/modules/organizer/handlers/profile/update-organizer-profile.handler";
import { getOrganizerSlugAvailability } from "@/modules/organizer/handlers/get-organizer-slug-availability";
import { getOrganizerEventSalesStatsHandler } from "@/modules/organizer/handlers/events/get-organizer-event-sales-stats.handler";
import { postOrganizerEventAnalytics } from "@/modules/organizer/handlers/analytics/post-organizer-event-analytics";
import { updateEventTicketQuantityHandler } from "@/modules/organizer/handlers/events/update-event-ticket-quantity.handler";
import { postOrganizerEventCheckinHandler } from "@/modules/organizer/handlers/events/post-organizer-event-checkin.handler";
import { postOrganizerEventUndoCheckinHandler } from "@/modules/organizer/handlers/events/post-organizer-event-undo-checkin.handler";
import { postOrganizerEventPromoHandler } from "@/modules/organizer/handlers/events/post-organizer-event-promo.handler";
import { updateOrganizerEventPromo } from "@/modules/organizer/handlers/events/update-organizer-event-promo.handler";
import { getOrganizerEventPromoHandler } from "./handlers/events/get-organizer-event-promo";
import { assignRolesHandler } from "./handlers/team/assign-roles.handler";
import { updateTeamMemberHandler } from "./handlers/team/update-team-member.handler";
import { updateTeamMemberDetailsHandler } from "./handlers/team/update-team-member-details.handler";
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
import { getUserPermissionsHandler } from "./handlers/team/get-user-permissions.handler";
import { updateDefaultRolesHandler } from "./handlers/team/update-default-roles.handler";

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
import { patchOrganizerCampaignHandler } from "./handlers/marketing/update-organizer-campaign.handler";
import { deleteOrganizerCampaignHandler } from "./handlers/marketing/delete-organizer-campaign.handler";
import { postTriggerMarketingCampaignHandler } from "./handlers/marketing/post-trigger-marketing-campaign";
import { postOrganizerCampaignUnsubscribeHandler } from "./handlers/marketing/post-organizer-campaign-unsubscribe.handler";
import { deleteCampaignContactListHandler } from "./handlers/marketing/delete-campaign-contact-list.handler";
import { deleteCampaignEventHandler } from "./handlers/marketing/delete-campaign-event.handler";
import { addCampaignContactListHandler } from "./handlers/marketing/add-campaign-contact-list.handler";
import { addCampaignEventHandler } from "./handlers/marketing/add-campaign-event.handler";
import { getOrganizerRevenueAnalyticsHandler } from "./handlers/analytics/get-organizer-revenue-analytics";
import { getOrganizerBankAccountUpdateLinkHandler } from "./handlers/profile/get-organizer-profile.handler";
import { postOrganizerEventWalkinTicketHandler } from "./handlers/events/post-organizer-event-walkin-ticket.handler";
import { addTeamMemberHandler } from "./handlers/team/add-team-member.handler";
import { assignMemberToEventsHandler } from "./handlers/team/assign-member-to-events.handler";
import { deleteTeamMemberHandler } from "./handlers/team/delete-team-member.handler";
import { deleteOrganizerContactListHandler } from "./handlers/marketing/delete-organizer-contact-list.handler";
import { updateOrganizerContactListContactHandler } from "./handlers/marketing/update-organizer-contact-list-contact.handler";
import { getOrganizerEventSaleHandler } from "./handlers/events/get-organizer-event-sale.handler";
import { postOrganizerEventTrackingLinkHandler } from "./handlers/events/post-organizer-event-tracking-link.handler";
import { getAllOrganizerEventTrackingLinksHandler } from "./handlers/events/get-all-organizer-event-tracking-links";
import { postOrganizerEventEmailTicketHandler } from "./handlers/events/post-organizer-event-email-ticket.handler";
import { getAllOrganizersHandler } from "./handlers/get-all-organizer.handler";
import { getOrganizerOnlineCustomersCount } from "./handlers/analytics/get-organizer-online-customers-count";
import { getOrganizerTicketSalesAnalyticsHandler } from "./handlers/analytics/get-organizer-day-ticket-sales-analytics";
import { postOrganizerCustomerExportHandler } from "./handlers/customers/post-organizer-customer-export";
import { postOrganizerTransactionExportHandler } from "./handlers/sales/post-organizer-sales-export";
import { postOrganizerCustomerHandler } from "./handlers/customers/post-organizer-customer.handler";
import {
  getPayrollEmployeesHandler,
  addPayrollEmployeeFromMemberHandler,
  updatePayrollEmployeeHandler,
  getPayrollDashboardHandler,
  processBulkPaymentsHandler,
  getPayrollTransactionsHandler,
  invitePayrollEmployeeHandler,
  triggerStripeOnboardingHandler,
  getPayrollPayoutTrendHandler,
  deletePayrollEmployeeHandler,
  restorePayrollEmployeeHandler,
} from "./handlers/payroll";

import { postOrganizerInstantPayout } from "./handlers/wallet/post-organizer-instant-payout";

import { updateOrganizerPayoutScheduleHandler } from "./handlers/wallet/update-organizer-payout-schedule";
import { getOrganizerPayoutScheduleConfig } from "./handlers/wallet/get-organizer-payout-schedule-config";
import { postOrganizerSetupPaymentMethodIntentHandler } from "./handlers/wallet/post-organizer-setup-payment-method-intent.handler";
import { getOrganizerPaymentMethodsHandler } from "./handlers/wallet/get-organizer-payment-methods.handler";
import { deleteOrganizerPaymentMethodHandler } from "./handlers/wallet/delete-organizer-payment-method.handler";
import { postOrganizerTopupHandler } from "./handlers/wallet/post-organizer-topup.handler";
import { getOrganizerTopupHistoryHandler } from "./handlers/wallet/get-organizer-topup-history.handler";
import { postOrganizerPlatformTopupHandler } from "./handlers/wallet/post-organizer-platform-topup.handler";
import { getOrganizerPlatformBalanceHandler } from "./handlers/wallet/get-organizer-platform-balance.handler";
import { getOrganizerAppConfigHandler } from "@/modules/organizer/handlers/get-organizer-app-config.handler";
const organizerRouter = new Hono();

// Add event customers route after router declaration
organizerRouter.get(
  "/:organizerId/events/:eventId/customers",
  ...getOrganizerEventCustomersHandler,
);

// Public routes - no protection needed
organizerRouter.post("/onboard", ...postOrganizerOnboardingHandler);
organizerRouter.get("/slug-availability", ...getOrganizerSlugAvailability);
organizerRouter.get("/:slug", ...getOrganizerBySlugHandler);

// Basic stats - require read access
organizerRouter.get("/:organizerId/basic-stats", ...getOrganizerBasicStats);

// Frontend configuration - returns visible tabs based on RBAC permissions
organizerRouter.get("/:organizerId/frontend-config", ...getOrganizerFrontendConfigHandler);
organizerRouter.get("/:organizerId/app-config", ...getOrganizerAppConfigHandler);

// Event management routes
organizerRouter.get("/:organizerId/events", ...getAllOrganizerEventsHandler);

organizerRouter.post("/:organizerId/events/checkin", ...postOrganizerEventCheckinHandler);

organizerRouter.post("/:organizerId/events/undo-checkin", ...postOrganizerEventUndoCheckinHandler);

organizerRouter.post(
  "/:organizerId/events/walkin-ticket",
  ...postOrganizerEventWalkinTicketHandler,
);

organizerRouter.get("/:organizerId/events/:eventId", ...getOrganizerEventHandler);
// Promo code management
organizerRouter.post("/:organizerId/events/:eventId/promos", ...postOrganizerEventPromoHandler);
organizerRouter.get("/:organizerId/events/:eventId/promos", ...getOrganizerEventPromoHandler);
organizerRouter.patch(
  "/:organizerId/events/:eventId/promos/:promoId",
  ...updateOrganizerEventPromo,
);
organizerRouter.get("/:organizerId/events/:eventId/sales", ...getOrganizerEventSalesHandler);
organizerRouter.get(
  "/:organizerId/events/:eventId/sales/:transactionId",
  ...getOrganizerEventSaleHandler,
);
organizerRouter.post(
  "/:organizerId/events/:eventId/refund",
  ...postOrganizerEventTransactionRefundHandler,
);
organizerRouter.get(
  "/:organizerId/events/:eventId/sales/basic-stats",
  ...getOrganizerEventSalesStatsHandler,
);
// Ticket management
organizerRouter.get("/:organizerId/events/:eventId/tickets", ...getOrganizerEventTicketsHandler);
organizerRouter.patch(
  "/:organizerId/events/:eventId/tickets/update-quantity",
  ...updateEventTicketQuantityHandler,
);

organizerRouter.post(
  "/:organizerId/events/:eventId/tracking-links",
  ...postOrganizerEventTrackingLinkHandler,
);

organizerRouter.get(
  "/:organizerId/events/:eventId/tracking-links",
  ...getAllOrganizerEventTrackingLinksHandler,
);

// Global organizer sales and financial data
organizerRouter.get("/:organizerId/sales", ...getOrganizerSalesHandler);

// Wallet and payout information - highly sensitive
organizerRouter.get("/:organizerId/wallet/payouts", ...getOrganizerPayoutsHandler);
organizerRouter.post("/wallet/update-payout-schedule", ...updateOrganizerPayoutScheduleHandler);
organizerRouter.get(
  "/:organizerId/wallet/get-payout-schedule-config",
  ...getOrganizerPayoutScheduleConfig,
);
organizerRouter.get("/:organizerId/wallet/basic-stats", ...getOrganizerWalletStats);
organizerRouter.get("/:organizerId/wallet/payout-schedules", ...getOrganizerPayoutSchedules);

// Wallet topup and payment methods
organizerRouter.post(
  "/:organizerId/wallet/payment-methods/setup-intent",
  ...postOrganizerSetupPaymentMethodIntentHandler,
);
organizerRouter.get("/:organizerId/wallet/payment-methods", ...getOrganizerPaymentMethodsHandler);
organizerRouter.delete(
  "/:organizerId/wallet/payment-methods/:paymentMethodId",
  ...deleteOrganizerPaymentMethodHandler,
);
organizerRouter.post("/:organizerId/wallet/topup", ...postOrganizerTopupHandler);
organizerRouter.get("/:organizerId/wallet/topup-history", ...getOrganizerTopupHistoryHandler);
organizerRouter.post("/:organizerId/wallet/platform-topup", ...postOrganizerPlatformTopupHandler);
organizerRouter.get("/:organizerId/wallet/platform-balance", ...getOrganizerPlatformBalanceHandler);

// Customer management
organizerRouter.get("/:organizerId/customers", ...getOrganizerCustomersHandler);
organizerRouter.get(
  "/:organizerId/events/:eventId/customer-data",
  ...getOrganizerAbandonedCartCustomersHandler,
);
organizerRouter.post("/:organizerId/customers/restrict", ...postOrganizerRestrictCustomer);
organizerRouter.get(
  "/:organizerId/customers/:customerId/purchase-history",
  ...getOrganizerCustomerPurchaseHistory,
);
// Profile management
organizerRouter.get("/:organizerId/profile", ...getOrganizerProfileHandler);
organizerRouter.patch("/:organizerId/profile", ...updateOrganizerProfileHandler);
organizerRouter.post(
  "/:organizerId/bank-account-update-link",
  ...getOrganizerBankAccountUpdateLinkHandler,
);

organizerRouter.post(
  "/:organizerId/events/:eventId/email-ticket",
  ...postOrganizerEventEmailTicketHandler,
);

// Analytics
organizerRouter.post("/:organizerId/analytics/events", ...postOrganizerEventAnalytics);
organizerRouter.get("/:organizerId/analytics/revenue", ...getOrganizerRevenueAnalyticsHandler);
organizerRouter.get(
  "/:organizerId/analytics/day-ticket-sales",
  ...getOrganizerTicketSalesAnalyticsHandler,
);
organizerRouter.get(
  "/:organizerId/analytics/online-customers-count",
  ...getOrganizerOnlineCustomersCount,
);

organizerRouter.post("/:organizerId/marketing/contact-list", ...postOrganizerContactListHandler);
organizerRouter.delete(
  "/:organizerId/marketing/contact-list/:contactListId",
  ...deleteOrganizerContactListHandler,
);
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
organizerRouter.patch(
  "/:organizerId/marketing/contact-list/:contactListId/contacts",
  ...updateOrganizerContactListContactHandler,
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

// Campaign management - add/remove specific items
organizerRouter.post(
  "/:organizerId/marketing/campaign/:campaignId/contact-list",
  ...addCampaignContactListHandler,
);
organizerRouter.post(
  "/:organizerId/marketing/campaign/:campaignId/event",
  ...addCampaignEventHandler,
);
organizerRouter.delete(
  "/:organizerId/marketing/campaign/:campaignId/contact-list/:contactListId",
  ...deleteCampaignContactListHandler,
);
organizerRouter.delete(
  "/:organizerId/marketing/campaign/:campaignId/event/:eventId",
  ...deleteCampaignEventHandler,
);

// Team management routes - require team management permissions

organizerRouter.post("/:organizerId/team/assign-roles", ...assignRolesHandler);

organizerRouter.get("/:organizerId/team/permissions", ...getAllPermissionsHandler);

organizerRouter.get("/:organizerId/team/roles", ...getOrganizerRolesHandler);

organizerRouter.post("/:organizerId/team/roles", ...createRoleHandler);

organizerRouter.put("/:organizerId/team/roles/:roleId", ...updateRoleHandler);

organizerRouter.delete("/:organizerId/team/roles/:roleId", ...deleteRoleHandler);

organizerRouter.get("/:organizerId/team/roles/:roleId", ...getRoleDetailsHandler);

organizerRouter.get("/:organizerId/team/members", ...getTeamMembersHandler);

organizerRouter.post("/:organizerId/team/members", ...addTeamMemberHandler);

organizerRouter.put("/:organizerId/team/members/:userId", ...updateTeamMemberHandler);

organizerRouter.patch(
  "/:organizerId/team/members/:memberId/details",
  ...updateTeamMemberDetailsHandler,
);

organizerRouter.delete("/:organizerId/team/members/:memberId", ...deleteTeamMemberHandler);

organizerRouter.post("/:organizerId/team/assign-events", ...assignMemberToEventsHandler);

// New RBAC endpoints
organizerRouter.delete("/:organizerId/team/assign-roles", ...removeRoleAssignmentHandler);

organizerRouter.get("/:organizerId/team/user-roles", ...getUserRolesHandler);

organizerRouter.get("/:organizerId/team/user-permissions", ...getUserPermissionsHandler);

organizerRouter.post("/:organizerId/team/update-default-roles", ...updateDefaultRolesHandler);

organizerRouter.post("/customers/export", ...postOrganizerCustomerExportHandler);
organizerRouter.post("/customers", ...postOrganizerCustomerHandler);

organizerRouter.post("/sales/export", ...postOrganizerTransactionExportHandler);

organizerRouter.get("/", ...getAllOrganizersHandler);

// Payroll routes
organizerRouter.get("/:organizerId/payroll/dashboard", ...getPayrollDashboardHandler);
organizerRouter.get("/:organizerId/payroll/employees", ...getPayrollEmployeesHandler);
organizerRouter.get("/:organizerId/payroll/transactions", ...getPayrollTransactionsHandler);
organizerRouter.get("/:organizerId/payroll/payout-trend", ...getPayrollPayoutTrendHandler);
organizerRouter.post(
  "/:organizerId/payroll/employees/from-member",
  ...addPayrollEmployeeFromMemberHandler,
);
organizerRouter.post("/:organizerId/payroll/employees/invite", ...invitePayrollEmployeeHandler);
organizerRouter.patch("/:organizerId/payroll/employees/:memberId", ...updatePayrollEmployeeHandler);
organizerRouter.delete(
  "/:organizerId/payroll/employees/:memberId",
  ...deletePayrollEmployeeHandler,
);
organizerRouter.post(
  "/:organizerId/payroll/employees/:memberId/restore",
  ...restorePayrollEmployeeHandler,
);
organizerRouter.post(
  "/:organizerId/payroll/employees/:memberId/stripe-onboarding",
  ...triggerStripeOnboardingHandler,
);
organizerRouter.post("/:organizerId/payroll/process-payments", ...processBulkPaymentsHandler);

organizerRouter.post("/wallet/instant-payout", ...postOrganizerInstantPayout);

export default organizerRouter;
