export enum PermissionKey {
  SYSTEM_ADMIN = "system.admin",
  ADMIN_USERS = "admin.users",

  // Event Management
  EVENT_CREATE = "events.create",
  EVENT_READ = "events.read",
  EVENT_UPDATE = "events.update",
  EVENT_DELETE = "events.delete",
  EVENT_CHECKIN = "events.checkin",

  // Event Categories
  EVENT_CATEGORY_CREATE = "events.categories.create",
  EVENT_CATEGORY_UPDATE = "events.categories.update",
  EVENT_CATEGORY_DELETE = "events.categories.delete",

  // Ticket Management
  EVENT_TICKET_READ = "events.tickets.read",
  EVENT_TICKET_UPDATE = "events.tickets.update",
  EVENT_TICKET_COMP = "events.tickets.comp",
  EVENT_TICKET_WALKIN = "events.tickets.walkin",

  // Promo Codes
  EVENT_PROMO_CREATE = "events.promos.create",
  EVENT_PROMO_READ = "events.promos.read",
  EVENT_PROMO_UPDATE = "events.promos.update",
  EVENT_PROMO_DELETE = "events.promos.delete",

  // Sales & Financial Data
  SALES_READ = "sales.read",
  SALES_REFUND = "sales.refund",
  PAYMENTS_PAYOUTS = "payments.payouts",
  PAYMENTS_REFUNDS = "payments.refunds",
  PAYMENTS_SIMULATE = "payments.simulate",

  // Analytics
  ANALYTICS_READ = "analytics.read",
  ANALYTICS_EXPORT = "analytics.export",

  // Customer Management
  CUSTOMER_READ = "customers.read",
  CUSTOMER_RESTRICT = "customers.restrict",

  // Organizer Profile
  ORGANIZER_PROFILE_READ = "organizer.profile.read",
  ORGANIZER_PROFILE_UPDATE = "organizer.profile.update",
  ORGANIZER_STATS_READ = "organizer.stats.read",

  // Team Management
  TEAM_READ = "team.read",
  TEAM_MANAGE = "team.manage",
  TEAM_ROLE_MANAGE = "team.roles.manage",
  TEAM_PERMISSION_VIEW = "team.permissions.view",

  // Upload Management
  UPLOAD_CREATE = "uploads.create",

  // Marketing
  MARKETING_CAMPAIGN_TRIGGER = "marketing.campaigns.trigger",
  MARKETING_CAMPAIGN_READ = "marketing.campaigns.read",
  MARKETING_CAMPAIGN_UPDATE = "marketing.campaigns.update",
  MARKETING_CAMPAIGN_DELETE = "marketing.campaigns.delete",

  // Contact Lists
  MARKETING_CONTACT_LIST_READ = "marketing.contact.lists.read",
  MARKETING_CONTACT_LIST_CREATE = "marketing.contact.lists.create",
  MARKETING_CONTACT_LIST_UPDATE = "marketing.contact.lists.update",
  MARKETING_CONTACT_LIST_DELETE = "marketing.contact.lists.delete",
}

export type Permission = {
  key: PermissionKey;
  label: string;
};

export const permissions: Permission[] = [
  // System Permissions
  { key: PermissionKey.SYSTEM_ADMIN, label: "System Administration" },
  { key: PermissionKey.ADMIN_USERS, label: "Manage Users" },

  // Event Management
  { key: PermissionKey.EVENT_CREATE, label: "Create Events" },
  { key: PermissionKey.EVENT_READ, label: "View Events" },
  { key: PermissionKey.EVENT_UPDATE, label: "Edit Events" },
  { key: PermissionKey.EVENT_DELETE, label: "Delete Events" },
  { key: PermissionKey.EVENT_CHECKIN, label: "Check-in Tickets" },

  // Event Categories
  { key: PermissionKey.EVENT_CATEGORY_CREATE, label: "Create Event Categories" },
  { key: PermissionKey.EVENT_CATEGORY_UPDATE, label: "Update Event Categories" },
  { key: PermissionKey.EVENT_CATEGORY_DELETE, label: "Delete Event Categories" },

  // Ticket Management
  { key: PermissionKey.EVENT_TICKET_READ, label: "View Event Tickets" },
  { key: PermissionKey.EVENT_TICKET_UPDATE, label: "Update Event Tickets" },
  { key: PermissionKey.EVENT_TICKET_COMP, label: "Create Comp Tickets" },
  { key: PermissionKey.EVENT_TICKET_WALKIN, label: "Create Walk-in Tickets" },

  // Promo Codes
  { key: PermissionKey.EVENT_PROMO_CREATE, label: "Create Promo Codes" },
  { key: PermissionKey.EVENT_PROMO_READ, label: "View Promo Codes" },
  { key: PermissionKey.EVENT_PROMO_UPDATE, label: "Update Promo Codes" },
  { key: PermissionKey.EVENT_PROMO_DELETE, label: "Delete Promo Codes" },

  // Sales & Financial Data
  { key: PermissionKey.SALES_READ, label: "View Sales Data" },
  { key: PermissionKey.SALES_REFUND, label: "Process Refunds" },
  { key: PermissionKey.PAYMENTS_PAYOUTS, label: "Manage Payouts" },
  { key: PermissionKey.PAYMENTS_REFUNDS, label: "Process Payment Refunds" },
  { key: PermissionKey.PAYMENTS_SIMULATE, label: "Simulate Payments" },

  // Analytics
  { key: PermissionKey.ANALYTICS_READ, label: "View Analytics" },
  { key: PermissionKey.ANALYTICS_EXPORT, label: "Export Analytics" },

  // Customer Management
  { key: PermissionKey.CUSTOMER_READ, label: "View Customers" },
  { key: PermissionKey.CUSTOMER_RESTRICT, label: "Restrict Customers" },

  // Organizer Profile
  { key: PermissionKey.ORGANIZER_PROFILE_READ, label: "View Organizer Profile" },
  { key: PermissionKey.ORGANIZER_PROFILE_UPDATE, label: "Update Organizer Profile" },
  { key: PermissionKey.ORGANIZER_STATS_READ, label: "View Organizer Statistics" },

  // Team Management
  { key: PermissionKey.TEAM_READ, label: "View Team Members" },
  { key: PermissionKey.TEAM_MANAGE, label: "Manage Team Members" },
  { key: PermissionKey.TEAM_ROLE_MANAGE, label: "Manage Roles" },
  { key: PermissionKey.TEAM_PERMISSION_VIEW, label: "View Permissions" },

  // Upload Management
  { key: PermissionKey.UPLOAD_CREATE, label: "Upload Files" },

  // Marketing
  { key: PermissionKey.MARKETING_CAMPAIGN_TRIGGER, label: "Trigger Marketing Campaigns" },
];
