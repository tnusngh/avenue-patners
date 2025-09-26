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
    name: "Event Coordinator",
    description: "Can manage events and basic operations.",
    isDefault: true,
    permissions: [
      // Event Management
      PermissionKey.EVENT_CREATE,
      PermissionKey.EVENT_READ,
      PermissionKey.EVENT_UPDATE,
      PermissionKey.EVENT_CHECKIN,

      // Event Tickets
      PermissionKey.EVENT_TICKET_CREATE,
      PermissionKey.EVENT_TICKET_READ,
      PermissionKey.EVENT_TICKET_UPDATE,
      PermissionKey.EVENT_TICKET_DELETE,
      PermissionKey.EVENT_TICKET_COMP,
      PermissionKey.EVENT_TICKET_WALKIN,

      // Event Promos
      PermissionKey.EVENT_PROMO_CREATE,
      PermissionKey.EVENT_PROMO_READ,
      PermissionKey.EVENT_PROMO_UPDATE,

      // Sales & Analytics
      PermissionKey.SALES_CREATE,
      PermissionKey.SALES_READ,
      PermissionKey.SALES_UPDATE,
      PermissionKey.ANALYTICS_READ,

      PermissionKey.EVENT_TRACKING_LINK_CREATE,
      PermissionKey.EVENT_TRACKING_LINK_READ,
      PermissionKey.EVENT_TRACKING_LINK_UPDATE,
      PermissionKey.EVENT_TRACKING_LINK_DELETE,

      // Upload Management
      PermissionKey.UPLOAD_CREATE,
      PermissionKey.UPLOAD_READ,

      // Organizer Profile
      PermissionKey.ORGANIZER_PROFILE_READ,
    ],
  },
  {
    name: "Payroll Manager",
    description: "Can manage payroll employees and process payments.",
    isDefault: true,
    permissions: [
      // Payroll Management
      PermissionKey.PAYROLL_CREATE,
      PermissionKey.PAYROLL_READ,
      PermissionKey.PAYROLL_UPDATE,
      PermissionKey.PAYROLL_DELETE,
      PermissionKey.PAYROLL_PROCESS,
      PermissionKey.PAYROLL_REPORTS,

      // Team Management (to view existing team members)
      PermissionKey.TEAM_READ,

      // Basic organizer access
      PermissionKey.ORGANIZER_PROFILE_READ,

      // Financial data access (needed for payroll)
      PermissionKey.PAYMENTS_READ,
      PermissionKey.ANALYTICS_READ,
    ],
  },
  {
    name: "Event Staff",
    description:
      "Can only access specific events they are assigned to. Limited to assigned events only.",
    isDefault: true,
    permissions: [
      // Event Management (limited to assigned events)
      PermissionKey.EVENT_READ,
      PermissionKey.EVENT_CHECKIN,

      // Event Tickets (limited to assigned events)
      PermissionKey.EVENT_TICKET_READ,
      PermissionKey.EVENT_TICKET_WALKIN,

      // Basic organizer access
      PermissionKey.ORGANIZER_PROFILE_READ,
    ],
  },
  // {
  //   name: "Receptionist",
  //   description: "Can view events and check in tickets.",
  //   isDefault: true,
  //   permissions: [
  //     // Event Management
  //     PermissionKey.EVENT_READ,
  //     PermissionKey.EVENT_CHECKIN,

  //     // Event Tickets
  //     PermissionKey.EVENT_TICKET_READ,
  //     PermissionKey.EVENT_TICKET_WALKIN,

  //     // Customer Management
  //     PermissionKey.CUSTOMER_READ,
  //     PermissionKey.CUSTOMER_UPDATE,

  //     // Organizer Profile
  //     PermissionKey.ORGANIZER_PROFILE_READ,
  //   ],
  // },
  // {
  //   name: "Sales Analyst",
  //   description: "Can view sales data and analytics.",
  //   isDefault: true,
  //   permissions: [
  //     // Event Management
  //     PermissionKey.EVENT_READ,

  //     // Sales & Analytics
  //     PermissionKey.SALES_READ,
  //     PermissionKey.ANALYTICS_READ,
  //     PermissionKey.ANALYTICS_EXPORT,

  //     // Customer Management
  //     PermissionKey.CUSTOMER_READ,

  //     // Organizer Profile
  //     PermissionKey.ORGANIZER_PROFILE_READ,
  //     PermissionKey.ORGANIZER_STATS_READ,

  //     // Payments
  //     PermissionKey.PAYMENTS_READ,
  //     PermissionKey.PAYMENTS_PAYOUTS_READ,
  //   ],
  // },
  // {
  //   name: "Marketing Manager",
  //   description: "Can manage marketing campaigns and contact lists.",
  //   isDefault: true,
  //   permissions: [
  //     // Event Management
  //     PermissionKey.EVENT_READ,

  //     // Marketing
  //     PermissionKey.MARKETING_CREATE,
  //     PermissionKey.MARKETING_READ,
  //     PermissionKey.MARKETING_UPDATE,

  //     // Marketing Campaigns
  //     PermissionKey.MARKETING_CAMPAIGN_CREATE,
  //     PermissionKey.MARKETING_CAMPAIGN_READ,
  //     PermissionKey.MARKETING_CAMPAIGN_UPDATE,
  //     PermissionKey.MARKETING_CAMPAIGN_TRIGGER,

  //     // Contact Lists
  //     PermissionKey.MARKETING_CONTACT_LIST_CREATE,
  //     PermissionKey.MARKETING_CONTACT_LIST_READ,
  //     PermissionKey.MARKETING_CONTACT_LIST_UPDATE,

  //     // Analytics
  //     PermissionKey.ANALYTICS_READ,

  //     // Customer Management
  //     PermissionKey.CUSTOMER_READ,
  //   ],
  // },
  // {
  //   name: "Financial Manager",
  //   description: "Can manage payments, payouts, and financial data.",
  //   isDefault: true,
  //   permissions: [
  //     // Sales & Analytics
  //     PermissionKey.SALES_READ,
  //     PermissionKey.SALES_UPDATE,
  //     PermissionKey.SALES_REFUND,
  //     PermissionKey.ANALYTICS_READ,
  //     PermissionKey.ANALYTICS_EXPORT,

  //     // Payments
  //     PermissionKey.PAYMENTS_READ,
  //     PermissionKey.PAYMENTS_PAYOUTS_READ,
  //     PermissionKey.PAYMENTS_PAYOUTS_UPDATE,
  //     PermissionKey.PAYMENTS_REFUNDS_READ,
  //     PermissionKey.PAYMENTS_REFUNDS_UPDATE,

  //     // Customer Management
  //     PermissionKey.CUSTOMER_READ,
  //     PermissionKey.CUSTOMER_RESTRICT,

  //     // Organizer Profile
  //     PermissionKey.ORGANIZER_PROFILE_READ,
  //     PermissionKey.ORGANIZER_STATS_READ,
  //   ],
  // },
  // {
  //   name: "Team Manager",
  //   description: "Can manage team members and roles.",
  //   isDefault: true,
  //   permissions: [
  //     // Event Management
  //     PermissionKey.EVENT_READ,

  //     // Team Management
  //     PermissionKey.TEAM_READ,
  //     PermissionKey.TEAM_MANAGE,
  //     PermissionKey.TEAM_ROLE_READ,
  //     PermissionKey.TEAM_ROLE_MANAGE,
  //     PermissionKey.TEAM_PERMISSION_READ,
  //     PermissionKey.TEAM_PERMISSION_VIEW,

  //     // Organizer Profile
  //     PermissionKey.ORGANIZER_PROFILE_READ,
  //     PermissionKey.ORGANIZER_STATS_READ,
  //   ],
  // },
];
