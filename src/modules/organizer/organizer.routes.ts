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

const organizerRouter = new Hono();

organizerRouter.post("/onboard", ...postOrganizerOnboardingHandler);
organizerRouter.get("/slug-availability", ...getOrganizerSlugAvailability);
organizerRouter.get("/:slug", ...getOrganizerBySlugHandler);
organizerRouter.get("/:organizerId/basic-stats", ...getOrganizerBasicStats);
organizerRouter.get("/:organizerId/events", ...getAllOrganizerEventsHandler);
organizerRouter.post("/:organizerId/events/checkin", ...postOrganizerEventCheckinHandler);
organizerRouter.post("/:organizerId/events/comp-ticket", ...postOrganizerEventCompTicketHandler);
organizerRouter.get("/:organizerId/events/:eventId", ...getOrganizerEventHandler);
organizerRouter.post("/:organizerId/events/:eventId/promos", ...postOrganizerEventPromoHandler);
organizerRouter.get("/:organizerId/events/:eventId/promos", ...getOrganizerEventPromoHandler);
organizerRouter.patch(
  "/:organizerId/events/:eventId/promos/:promoId",
  ...updateOrganizerEventPromo,
);
organizerRouter.get("/:organizerId/events/:eventId/sales", ...getOrganizerEventSalesHandler);
organizerRouter.post(
  "/:organizerId/events/:eventId/refund",
  ...postOrganizerEventTransactionRefundHandler,
);
organizerRouter.get(
  "/:organizerId/events/:eventId/sales/basic-stats",
  ...getOrganizerEventSalesStatsHandler,
);
organizerRouter.get("/:organizerId/events/:eventId/tickets", ...getOrganizerEventTicketsHandler);
organizerRouter.patch(
  "/:organizerId/events/:eventId/tickets/update-quantity",
  ...updateEventTicketQuantityHandler,
);
organizerRouter.get("/:organizerId/sales", ...getOrganizerSalesHandler);
organizerRouter.get("/:organizerId/wallet/payouts", ...getOrganizerPayoutsHandler);
organizerRouter.get("/:organizerId/wallet/basic-stats", ...getOrganizerWalletStats);
organizerRouter.get("/:organizerId/customers", ...getOrganizerCustomersHandler);
organizerRouter.post("/:organizerId/customers/restrict", ...postOrganizerRestrictCustomer);
organizerRouter.get(
  "/:organizerId/customers/:customerId/purchase-history",
  ...getOrganizerCustomerPurchaseHistory,
);
organizerRouter.get("/:organizerId/profile", ...getOrganizerProfileHandler);
organizerRouter.patch("/:organizerId/profile", ...updateOrganizerProfileHandler);
organizerRouter.post("/:organizerId/analytics/events", ...postOrganizerEventAnalytics);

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

export default organizerRouter;
