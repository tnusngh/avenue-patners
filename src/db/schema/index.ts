import type { PgTransaction } from "drizzle-orm/pg-core";
import type { NodePgQueryResultHKT } from "drizzle-orm/node-postgres";
import type { ExtractTablesWithRelations } from "drizzle-orm";

export {
  userTable,
  UserRole,
  NewUser,
  User,
  userRoleEnum,
  userTableRelations,
} from "./user/users.db";
export {
  eventAttachmentsTable,
  eventAttachmentsRelations,
  EventAttachment,
  EventAttachmentType,
  eventAttachmentType,
  NewEventAttachment,
  UpdateEventAttachment,
} from "./event/event_attachments.db";
export {
  eventsLineUpTable,
  eventsLineUpRelations,
  EventLineUp,
  NewEventLineUp,
  UpdateEventLineUp,
} from "./event/event_lineup.db";
export {
  eventsTable,
  eventsRelations,
  Event,
  EventType,
  eventTypes,
  NewEvent,
  UpdateEvent,
} from "./event/events.db";
export {
  eventCategoryTable,
  EventCategory,
  UpdateEventCategory,
  NewEventCategory,
} from "./event/event_category.db";
export {
  organizerMembersTable,
  organizerMembersTableRelations,
  OrganizerMember,
  NewOrganizerMember,
  UpdateOrganizerMember,
} from "./organizer/organizer_members.db";
export {
  organizerMembersEventsTable,
  organizerMembersEventsTableRelations,
  OrganizerMemberEvents,
  NewOrganizerMemberEvents,
  UpdateOrganizerMemberEvents,
} from "./organizer/organizer_members_events.db";
export {
  organizerRolesTable,
  NewOrganizerRole,
  OrganizerRole,
  UpdateOrganizerRole,
  organizerRolePermissionsTable,
  organizerRolePermissionsTableRelations,
  organizerRolesTableRelations,
} from "./organizer/organizer_roles.db";
export {
  organizersTable,
  Organizer,
  UpdateOrganizer,
  NewOrganizer,
  organizerRelations,
} from "./organizer/organizers.db";
export { organizerSocialsTable, organizerSocialsRelations } from "./organizer/organizer_socials.db";
export { permissionsTable } from "./common/permissions.db";
export {
  eventTicketsTable,
  eventTicketsRelations,
  EventTicket,
  NewEventTicket,
  UpdateEventTicket,
} from "./event/event_tickets.db";
export { sessionTable, NewSession, Session } from "./user/sessions.db";
export {
  eventTicketIntentTable,
  EventTicketIntent,
  EventTicketIntentStatus,
  eventTicketIntentStatusEnum,
  NewEventTicketIntent,
  UpdateEventTicketIntent,
} from "./payments/event_ticket_intent.db";
export {
  eventTicketTransactionTable,
  eventTicketTransactionRelations,
  EventTicketTransaction,
  NewEventTicketTransaction,
  TransactionStatus,
  transactionStatusEnum,
  UpdateEventTicketTransaction,
  ticketTransactionStatusEnum,
  TicketTransactionCheckinStatus,
  TicketTransactionType,
  ticketTransactionTypeEnum,
  TicketTransactionPaymentMethod,
  ticketTransactionPaymentMethodEnum,
} from "./event/event_tickets_transactions.db";
export { countryTable } from "./common/country.db";
export {
  userSavedEventsTable,
  userSavedEventsRelations,
  UserSavedEvents,
  UserSavedEventsInsert,
  UserSavedEventsUpdate,
} from "./user/users_saved_events.db";
export {
  eventTicketCartTable,
  eventTicketCartItemsTable,
  eventTicketCartItemsRelations,
  eventTicketCartRelations,
  EventTicketCart,
  EventTicketCartItem,
  NewEventTicketCart,
  NewEventTicketCartItem,
  UpdateEventTicketCart,
  UpdateEventTicketCartItem,
  CartStatus,
  cartStatus,
} from "./event/event_ticket_cart.db";
export {
  payoutStatusEnum,
  payoutsTable,
  payoutsRelations,
  NewPayout,
  PayoutStatus,
  Payout,
  UpdatePayout,
} from "./payments/payouts.db";
export {
  NewOrganizerCustomer,
  OrganizerCustomer,
  organizerCustomersRelations,
  organizerCustomersTable,
  UpdateOrganizerCustomer,
  OrganizerCustomerType,
  organizerCustomerTypeEnum,
} from "./organizer/organizer_customers.db";
export {
  NewOrganizerSettings,
  OrganizerSettings,
  organizerSettingsRelations,
  organizerSettingsTable,
  UpdateOrganizerSettings,
  PayoutScheduleType,
  payoutScheduleTypeEnum,
} from "./organizer/organizer_settings.db";
export {
  organizerTopupsTable,
  organizerTopupsRelations,
  OrganizerTopup,
  NewOrganizerTopup,
  TopupStatus,
  topupStatusEnum,
} from "./organizer/organizer_topups.db";
export {
  eventCheckinsTable,
  eventTicketTransactionsCheckinsRelations,
  NewEventCheckin,
  EventCheckin,
  UpdateEventCheckin,
} from "./event/event_checkins.db";
export {
  eventCheckinsItemsTable,
  eventCheckinsItemsRelations,
  EventCheckinsItem,
  NewEventCheckinsItem,
  UpdateEventCheckinsItem,
} from "./event/event_checkins_items.db";
export {
  EventPromo,
  EventPromoEventTicket,
  NewEventPromo,
  NewEventPromoEventTicket,
  eventPromosEventTicketsTable,
  eventPromosTable,
  eventPromosEventTicketsTableRelations,
  eventPromosTableRelations,
  EventPromoDiscountType,
  EventPromoStats,
  promoDiscountTypeEnum,
} from "./event/event_promos.db";
export {
  eventTicketTransactionRefundTable,
  NewEventTicketTransactionRefund,
  EventTicketTransactionRefund,
  UpdateEventTicketTransactionRefund,
  eventTicketTransactionRefundRelations,
  EventTicketTransactionRefundStatus,
  eventTicketTransactionRefundStatusEnum,
} from "./payments/event_ticket_transaction_refund.db";

export {
  ContactList,
  NewContactList,
  UpdateContactList,
  contactListsTable,
  contactListsTableRelations,
} from "./marketing/contact_lists.db";

export {
  ContactListContact,
  NewContactListContact,
  UpdateContactListContact,
  contactListsContactsTable,
  contactListsContactsTableRelations,
} from "./marketing/contact_lists_contacts.db";

export {
  Campaign,
  CampaignStatus,
  CampaignStats,
  NewCampaign,
  UpdateCampaign,
  campaignRelations,
  campaignStatusEnum,
  campaignTable,
  campaignType,
  CampaignType,
  CampaignIntention,
  campaignIntention,
} from "./marketing/campaign.db";
export {
  CampaignContactList,
  NewCampaignContactList,
  UpdateCampaignContactList,
  campaignContactListsTable,
  campaignContactListsTableRelations,
} from "./marketing/campaign_contact_lists.db";
export {
  CampaignUnsubscribe,
  NewCampaignUnsubscribe,
  UpdateCampaignUnsubscribe,
  campaignUnsubscribesRelations,
  campaignUnsubscribesTable as campaignUnsubscribesTable,
} from "./marketing/unsubscribes.db";

export { OTPReason, otpReasonEnum, otpTable, otpTableRelations } from "./user/otp.db";

export {
  eventTrackingLinksTable as trackingLinksTable,
  trackingLinksTableRelations,
  TrackingLink,
  NewTrackingLink,
  UpdateTrackingLink,
  EventTrackingLinkStats,
} from "./event/event_tracking_links.db";

export {
  CampaignEvent,
  NewCampaignEvent,
  UpdateCampaignEvent,
  campaignEventsTable,
  campaignEventsRelations,
  CampaignEventTargetAudience,
  campaignEventTargetAudienceEnum,
} from "./marketing/campaign_events.db";

export {
  payrollTransactionsTable,
  payrollTransactionsTableRelations,
  PayrollTransaction,
  NewPayrollTransaction,
  UpdatePayrollTransaction,
  PayrollTransactionStatus,
  payrollTransactionStatusEnum,
  PayrollTransactionMetadata,
} from "./organizer/payroll_transactions.db";

export {
  eventTicketsTransactionsQrsTable,
  eventTicketsTransactionsQrsRelations,
  EventTicketsTransactionsQrs,
  NewEventTicketsTransactionsQrs,
  UpdateEventTicketsTransactionsQrs,
} from "./event/event_tickets_transactions_qrs.db";

export type DBTransaction = PgTransaction<
  NodePgQueryResultHKT,
  // eslint-disable-next-line @typescript-eslint/consistent-type-imports
  typeof import("@/db/schema"),
  ExtractTablesWithRelations<
    // eslint-disable-next-line @typescript-eslint/consistent-type-imports
    typeof import("@/db/schema")
  >
>;
