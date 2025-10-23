import { PermissionKey } from "./permissions";

export const defaultRoles = [
  {
    name: "Administrator",
    description: "Full access to all event and organizer features.",
    isDefault: false,
    permissions: [
      PermissionKey.SYSTEM_ADMIN, // This permission allows the user to bypass all permission checks
    ],
  },
  {
    name: "Event Manager",
    description: "Event-level access with ability to manage events, tickets, and basic operations.",
    isDefault: true,
    permissions: [
      // Dashboard - View overview metrics
      PermissionKey.ANALYTICS_READ,
      PermissionKey.ORGANIZER_STATS_READ,

      // Events - Create/Edit/Publish events, Manage tickets & pricing, Archive/Delete events
      PermissionKey.EVENT_CREATE,
      PermissionKey.EVENT_READ,
      PermissionKey.EVENT_UPDATE,
      PermissionKey.EVENT_DELETE,
      PermissionKey.EVENT_TICKET_CREATE,
      PermissionKey.EVENT_TICKET_READ,
      PermissionKey.EVENT_TICKET_UPDATE,
      PermissionKey.EVENT_TICKET_DELETE,
      PermissionKey.EVENT_TICKET_COMP,
      PermissionKey.EVENT_TICKET_WALKIN,
      PermissionKey.EVENT_TICKET_EMAIL,
      PermissionKey.EVENT_CHECKIN,

      // Wallet - View payouts summary only
      PermissionKey.PAYMENTS_PAYOUTS_READ,

      // Customers - View customer data, Issue refunds/resend tickets
      PermissionKey.CUSTOMER_READ,
      PermissionKey.CUSTOMER_UPDATE,
      PermissionKey.SALES_REFUND,

      // Marketing - Create campaigns/promo codes, View analytics & conversions
      PermissionKey.MARKETING_CREATE,
      PermissionKey.MARKETING_READ,
      PermissionKey.MARKETING_UPDATE,
      PermissionKey.MARKETING_CAMPAIGN_CREATE,
      PermissionKey.MARKETING_CAMPAIGN_READ,
      PermissionKey.MARKETING_CAMPAIGN_UPDATE,
      PermissionKey.MARKETING_CAMPAIGN_TRIGGER,
      PermissionKey.EVENT_PROMO_CREATE,
      PermissionKey.EVENT_PROMO_READ,
      PermissionKey.EVENT_PROMO_UPDATE,
      PermissionKey.EVENT_PROMO_DELETE,
      PermissionKey.EVENT_TRACKING_LINK_CREATE,
      PermissionKey.EVENT_TRACKING_LINK_READ,
      PermissionKey.EVENT_TRACKING_LINK_UPDATE,
      PermissionKey.EVENT_TRACKING_LINK_DELETE,

      // Team - View team roles only
      PermissionKey.TEAM_READ,
      PermissionKey.TEAM_ROLE_READ,

      // Analytics & Reports - View sales & attendance
      PermissionKey.SALES_READ,
      PermissionKey.SALES_CREATE,
      PermissionKey.SALES_UPDATE,

      // Profile - View only
      PermissionKey.ORGANIZER_PROFILE_READ,

      // Payroll - View own payout summary
      // PermissionKey.PAYROLL_READ,

      // Upload Management
      PermissionKey.UPLOAD_CREATE,
      PermissionKey.UPLOAD_READ,
    ],
  },
  {
    name: "Finance Manager",
    description:
      "Finance & reports only access with ability to manage payments, payouts, and financial data.",
    isDefault: true,
    permissions: [
      // Dashboard - View overview metrics
      PermissionKey.ANALYTICS_READ,
      PermissionKey.ORGANIZER_STATS_READ,

      // Wallet - View payouts summary, Manage payouts/Stripe account
      PermissionKey.PAYMENTS_READ,
      PermissionKey.PAYMENTS_PAYOUTS_READ,
      PermissionKey.PAYMENTS_PAYOUTS_UPDATE,
      PermissionKey.PAYMENTS_WALLET_UPDATE,

      // Customers - View customer data, Issue refunds/resend tickets
      PermissionKey.CUSTOMER_READ,
      PermissionKey.CUSTOMER_UPDATE,
      PermissionKey.SALES_REFUND,

      // Marketing - View analytics & conversions only
      PermissionKey.ANALYTICS_READ,

      // Team - View team roles only
      PermissionKey.TEAM_READ,
      PermissionKey.TEAM_ROLE_READ,

      // Analytics & Reports - View sales & attendance, Export financial reports
      PermissionKey.SALES_READ,
      PermissionKey.SALES_CREATE,
      PermissionKey.SALES_UPDATE,
      PermissionKey.ANALYTICS_EXPORT,

      // Profile - View only
      PermissionKey.ORGANIZER_PROFILE_READ,

      // Payroll - All payroll permissions
      PermissionKey.PAYROLL_CREATE,
      PermissionKey.PAYROLL_READ,
      PermissionKey.PAYROLL_UPDATE,
      PermissionKey.PAYROLL_DELETE,
      PermissionKey.PAYROLL_PROCESS,
      PermissionKey.PAYROLL_REPORTS,

      // Upload Management
      PermissionKey.UPLOAD_READ,
    ],
  },
  {
    name: "Door Staff",
    description: "Live event check-in only access for event day operations.",
    isDefault: true,
    permissions: [
      // Events - Check-in only
      PermissionKey.EVENT_READ,
      PermissionKey.EVENT_CHECKIN,

      // Event Tickets - Walk-in tickets only
      PermissionKey.EVENT_TICKET_READ,
      PermissionKey.EVENT_TICKET_WALKIN,
      PermissionKey.EVENT_TICKET_EMAIL,

      // Customers - View customer data only
      PermissionKey.CUSTOMER_READ,

      // Analytics & Reports - View sales & attendance
      PermissionKey.SALES_READ,

      // Profile - View only
      PermissionKey.ORGANIZER_PROFILE_READ,

      // Payroll - View own payout summary
      // PermissionKey.PAYROLL_READ,
    ],
  },
  {
    name: "Marketing Manager",
    description:
      "Marketing & outreach only access with ability to create campaigns and manage marketing operations.",
    isDefault: true,
    permissions: [
      // Dashboard - View overview metrics
      PermissionKey.ANALYTICS_READ,
      PermissionKey.ORGANIZER_STATS_READ,

      // Customers - View customer data only
      PermissionKey.CUSTOMER_READ,

      // Marketing - Create campaigns/promo codes, View analytics & conversions
      PermissionKey.MARKETING_CREATE,
      PermissionKey.MARKETING_READ,
      PermissionKey.MARKETING_UPDATE,
      PermissionKey.MARKETING_CAMPAIGN_CREATE,
      PermissionKey.MARKETING_CAMPAIGN_READ,
      PermissionKey.MARKETING_CAMPAIGN_UPDATE,
      PermissionKey.MARKETING_CAMPAIGN_TRIGGER,
      PermissionKey.MARKETING_CONTACT_LIST_CREATE,
      PermissionKey.MARKETING_CONTACT_LIST_READ,
      PermissionKey.MARKETING_CONTACT_LIST_UPDATE,
      PermissionKey.EVENT_PROMO_CREATE,
      PermissionKey.EVENT_PROMO_READ,
      PermissionKey.EVENT_PROMO_UPDATE,
      PermissionKey.EVENT_PROMO_DELETE,
      PermissionKey.EVENT_TRACKING_LINK_CREATE,
      PermissionKey.EVENT_TRACKING_LINK_READ,
      PermissionKey.EVENT_TRACKING_LINK_UPDATE,
      PermissionKey.EVENT_TRACKING_LINK_DELETE,

      // Team - View team roles only
      PermissionKey.TEAM_READ,
      PermissionKey.TEAM_ROLE_READ,

      // Analytics & Reports - View sales & attendance
      PermissionKey.SALES_READ,

      // Profile - View only
      PermissionKey.ORGANIZER_PROFILE_READ,

      // Payroll - View own payout summary
      // PermissionKey.PAYROLL_READ,

      // Upload Management
      PermissionKey.UPLOAD_CREATE,
      PermissionKey.UPLOAD_READ,
    ],
  },
];
