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
  EVENT_CATEGORY_READ = "events.categories.read",
  EVENT_CATEGORY_UPDATE = "events.categories.update",
  EVENT_CATEGORY_DELETE = "events.categories.delete",

  // Ticket Management
  EVENT_TICKET_CREATE = "events.tickets.create",
  EVENT_TICKET_READ = "events.tickets.read",
  EVENT_TICKET_UPDATE = "events.tickets.update",
  EVENT_TICKET_DELETE = "events.tickets.delete",
  EVENT_TICKET_COMP = "events.tickets.comp",
  EVENT_TICKET_WALKIN = "events.tickets.walkin",
  EVENT_TICKET_EMAIL = "events.tickets.email",

  // Promo Codes
  EVENT_PROMO_CREATE = "events.promos.create",
  EVENT_PROMO_READ = "events.promos.read",
  EVENT_PROMO_UPDATE = "events.promos.update",
  EVENT_PROMO_DELETE = "events.promos.delete",

  // Sales & Financial Data
  SALES_CREATE = "sales.create",
  SALES_READ = "sales.read",
  SALES_UPDATE = "sales.update",
  SALES_DELETE = "sales.delete",
  SALES_REFUND = "sales.refund",

  // Payments
  PAYMENTS_CREATE = "payments.create",
  PAYMENTS_READ = "payments.read",
  PAYMENTS_UPDATE = "payments.update",
  PAYMENTS_DELETE = "payments.delete",
  PAYMENTS_PAYOUTS_CREATE = "payments.payouts.create",
  PAYMENTS_PAYOUTS_READ = "payments.payouts.read",
  PAYMENTS_PAYOUTS_UPDATE = "payments.payouts.update",
  PAYMENTS_PAYOUTS_DELETE = "payments.payouts.delete",
  PAYMENTS_REFUNDS_CREATE = "payments.refunds.create",
  PAYMENTS_REFUNDS_READ = "payments.refunds.read",
  PAYMENTS_REFUNDS_UPDATE = "payments.refunds.update",
  PAYMENTS_REFUNDS_DELETE = "payments.refunds.delete",
  PAYMENTS_SIMULATE = "payments.simulate",
  PAYMENTS_WALLET_UPDATE = "payments.wallet.update",
  PAYMENTS_WALLET_WITHDRAW = "payments.wallet.withdraw",
  PAYMENTS_WALLET_DEPOSIT = "payments.wallet.deposit",

  // Analytics
  ANALYTICS_CREATE = "analytics.create",
  ANALYTICS_READ = "analytics.read",
  ANALYTICS_UPDATE = "analytics.update",
  ANALYTICS_DELETE = "analytics.delete",
  ANALYTICS_EXPORT = "analytics.export",

  // Customer Management
  CUSTOMER_CREATE = "customers.create",
  CUSTOMER_READ = "customers.read",
  CUSTOMER_UPDATE = "customers.update",
  CUSTOMER_DELETE = "customers.delete",
  CUSTOMER_RESTRICT = "customers.restrict",

  // Organizer Profile
  ORGANIZER_CREATE = "organizer.create",
  ORGANIZER_READ = "organizer.read",
  ORGANIZER_UPDATE = "organizer.update",
  ORGANIZER_DELETE = "organizer.delete",
  ORGANIZER_PROFILE_CREATE = "organizer.profile.create",
  ORGANIZER_PROFILE_READ = "organizer.profile.read",
  ORGANIZER_PROFILE_UPDATE = "organizer.profile.update",
  ORGANIZER_PROFILE_DELETE = "organizer.profile.delete",
  ORGANIZER_STATS_CREATE = "organizer.stats.create",
  ORGANIZER_STATS_READ = "organizer.stats.read",
  ORGANIZER_STATS_UPDATE = "organizer.stats.update",
  ORGANIZER_STATS_DELETE = "organizer.stats.delete",

  // Team Management
  TEAM_CREATE = "team.create",
  TEAM_READ = "team.read",
  TEAM_UPDATE = "team.update",
  TEAM_DELETE = "team.delete",
  TEAM_MANAGE = "team.manage",
  TEAM_ROLE_CREATE = "team.roles.create",
  TEAM_ROLE_READ = "team.roles.read",
  TEAM_ROLE_UPDATE = "team.roles.update",
  TEAM_ROLE_DELETE = "team.roles.delete",
  TEAM_ROLE_MANAGE = "team.roles.manage",
  TEAM_PERMISSION_CREATE = "team.permissions.create",
  TEAM_PERMISSION_READ = "team.permissions.read",
  TEAM_PERMISSION_UPDATE = "team.permissions.update",
  TEAM_PERMISSION_DELETE = "team.permissions.delete",
  TEAM_PERMISSION_VIEW = "team.permissions.view",

  // Upload Management
  UPLOAD_CREATE = "uploads.create",
  UPLOAD_READ = "uploads.read",
  UPLOAD_UPDATE = "uploads.update",
  UPLOAD_DELETE = "uploads.delete",

  // Marketing
  MARKETING_CREATE = "marketing.create",
  MARKETING_READ = "marketing.read",
  MARKETING_UPDATE = "marketing.update",
  MARKETING_DELETE = "marketing.delete",
  MARKETING_CAMPAIGN_CREATE = "marketing.campaigns.create",
  MARKETING_CAMPAIGN_READ = "marketing.campaigns.read",
  MARKETING_CAMPAIGN_UPDATE = "marketing.campaigns.update",
  MARKETING_CAMPAIGN_DELETE = "marketing.campaigns.delete",
  MARKETING_CAMPAIGN_TRIGGER = "marketing.campaigns.trigger",

  // Contact Lists
  MARKETING_CONTACT_LIST_CREATE = "marketing.contact.lists.create",
  MARKETING_CONTACT_LIST_READ = "marketing.contact.lists.read",
  MARKETING_CONTACT_LIST_UPDATE = "marketing.contact.lists.update",
  MARKETING_CONTACT_LIST_DELETE = "marketing.contact.lists.delete",

  // Tracking Links
  EVENT_TRACKING_LINK_CREATE = "marketing.tracking.links.create",
  EVENT_TRACKING_LINK_READ = "marketing.tracking.links.read",
  EVENT_TRACKING_LINK_UPDATE = "marketing.tracking.links.update",
  EVENT_TRACKING_LINK_DELETE = "marketing.tracking.links.delete",

  // Payroll Management
  PAYROLL_CREATE = "payroll.create",
  PAYROLL_READ = "payroll.read",
  PAYROLL_UPDATE = "payroll.update",
  PAYROLL_DELETE = "payroll.delete",
  PAYROLL_PROCESS = "payroll.process",
  PAYROLL_REPORTS = "payroll.reports",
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
  { key: PermissionKey.EVENT_UPDATE, label: "Update Events" },
  { key: PermissionKey.EVENT_DELETE, label: "Delete Events" },
  { key: PermissionKey.EVENT_CHECKIN, label: "Check-in Tickets" },

  // Event Tracking Links
  { key: PermissionKey.EVENT_TRACKING_LINK_CREATE, label: "Create Tracking Links" },
  { key: PermissionKey.EVENT_TRACKING_LINK_READ, label: "View Tracking Links" },
  { key: PermissionKey.EVENT_TRACKING_LINK_UPDATE, label: "Update Tracking Links" },
  { key: PermissionKey.EVENT_TRACKING_LINK_DELETE, label: "Delete Tracking Links" },

  // Event Categories
  { key: PermissionKey.EVENT_CATEGORY_CREATE, label: "Create Event Categories" },
  { key: PermissionKey.EVENT_CATEGORY_READ, label: "View Event Categories" },
  { key: PermissionKey.EVENT_CATEGORY_UPDATE, label: "Update Event Categories" },
  { key: PermissionKey.EVENT_CATEGORY_DELETE, label: "Delete Event Categories" },

  // Ticket Management
  { key: PermissionKey.EVENT_TICKET_CREATE, label: "Create Event Tickets" },
  { key: PermissionKey.EVENT_TICKET_READ, label: "View Event Tickets" },
  { key: PermissionKey.EVENT_TICKET_UPDATE, label: "Update Event Tickets" },
  { key: PermissionKey.EVENT_TICKET_DELETE, label: "Delete Event Tickets" },
  { key: PermissionKey.EVENT_TICKET_COMP, label: "Create Comp Tickets" },
  { key: PermissionKey.EVENT_TICKET_WALKIN, label: "Create Walk-in Tickets" },
  { key: PermissionKey.EVENT_TICKET_EMAIL, label: "Email tickets to attendees" },

  // Promo Codes
  { key: PermissionKey.EVENT_PROMO_CREATE, label: "Create Promo Codes" },
  { key: PermissionKey.EVENT_PROMO_READ, label: "View Promo Codes" },
  { key: PermissionKey.EVENT_PROMO_UPDATE, label: "Update Promo Codes" },
  { key: PermissionKey.EVENT_PROMO_DELETE, label: "Delete Promo Codes" },

  // Sales & Financial Data
  { key: PermissionKey.SALES_CREATE, label: "Create Sales Records" },
  { key: PermissionKey.SALES_READ, label: "View Sales Data" },
  { key: PermissionKey.SALES_UPDATE, label: "Update Sales Records" },
  { key: PermissionKey.SALES_DELETE, label: "Delete Sales Records" },
  { key: PermissionKey.SALES_REFUND, label: "Process Refunds" },

  // Payments
  { key: PermissionKey.PAYMENTS_CREATE, label: "Create Payments" },
  { key: PermissionKey.PAYMENTS_READ, label: "View Payments" },
  { key: PermissionKey.PAYMENTS_UPDATE, label: "Update Payments" },
  { key: PermissionKey.PAYMENTS_DELETE, label: "Delete Payments" },
  { key: PermissionKey.PAYMENTS_PAYOUTS_CREATE, label: "Create Payouts" },
  { key: PermissionKey.PAYMENTS_PAYOUTS_READ, label: "View Payouts" },
  { key: PermissionKey.PAYMENTS_PAYOUTS_UPDATE, label: "Update Payouts" },
  { key: PermissionKey.PAYMENTS_PAYOUTS_DELETE, label: "Delete Payouts" },
  { key: PermissionKey.PAYMENTS_REFUNDS_CREATE, label: "Create Payment Refunds" },
  { key: PermissionKey.PAYMENTS_REFUNDS_READ, label: "View Payment Refunds" },
  { key: PermissionKey.PAYMENTS_REFUNDS_UPDATE, label: "Update Payment Refunds" },
  { key: PermissionKey.PAYMENTS_REFUNDS_DELETE, label: "Delete Payment Refunds" },
  { key: PermissionKey.PAYMENTS_SIMULATE, label: "Simulate Payments" },
  { key: PermissionKey.PAYMENTS_WALLET_UPDATE, label: "Update Wallet Config" },

  // Analytics
  { key: PermissionKey.ANALYTICS_CREATE, label: "Create Analytics Reports" },
  { key: PermissionKey.ANALYTICS_READ, label: "View Analytics" },
  { key: PermissionKey.ANALYTICS_UPDATE, label: "Update Analytics Reports" },
  { key: PermissionKey.ANALYTICS_DELETE, label: "Delete Analytics Reports" },
  { key: PermissionKey.ANALYTICS_EXPORT, label: "Export Analytics" },

  // Customer Management
  { key: PermissionKey.CUSTOMER_CREATE, label: "Create Customers" },
  { key: PermissionKey.CUSTOMER_READ, label: "View Customers" },
  { key: PermissionKey.CUSTOMER_UPDATE, label: "Update Customers" },
  { key: PermissionKey.CUSTOMER_DELETE, label: "Delete Customers" },
  { key: PermissionKey.CUSTOMER_RESTRICT, label: "Restrict Customers" },

  // Organizer Profile
  { key: PermissionKey.ORGANIZER_CREATE, label: "Create Organizers" },
  { key: PermissionKey.ORGANIZER_READ, label: "View Organizers" },
  { key: PermissionKey.ORGANIZER_UPDATE, label: "Update Organizers" },
  { key: PermissionKey.ORGANIZER_DELETE, label: "Delete Organizers" },
  { key: PermissionKey.ORGANIZER_PROFILE_CREATE, label: "Create Organizer Profiles" },
  { key: PermissionKey.ORGANIZER_PROFILE_READ, label: "View Organizer Profiles" },
  { key: PermissionKey.ORGANIZER_PROFILE_UPDATE, label: "Update Organizer Profiles" },
  { key: PermissionKey.ORGANIZER_PROFILE_DELETE, label: "Delete Organizer Profiles" },
  { key: PermissionKey.ORGANIZER_STATS_CREATE, label: "Create Organizer Statistics" },
  { key: PermissionKey.ORGANIZER_STATS_READ, label: "View Organizer Statistics" },
  { key: PermissionKey.ORGANIZER_STATS_UPDATE, label: "Update Organizer Statistics" },
  { key: PermissionKey.ORGANIZER_STATS_DELETE, label: "Delete Organizer Statistics" },

  // Team Management
  { key: PermissionKey.TEAM_CREATE, label: "Create Team Members" },
  { key: PermissionKey.TEAM_READ, label: "View Team Members" },
  { key: PermissionKey.TEAM_UPDATE, label: "Update Team Members" },
  { key: PermissionKey.TEAM_DELETE, label: "Delete Team Members" },
  { key: PermissionKey.TEAM_MANAGE, label: "Manage Team Members" },
  { key: PermissionKey.TEAM_ROLE_CREATE, label: "Create Team Roles" },
  { key: PermissionKey.TEAM_ROLE_READ, label: "View Team Roles" },
  { key: PermissionKey.TEAM_ROLE_UPDATE, label: "Update Team Roles" },
  { key: PermissionKey.TEAM_ROLE_DELETE, label: "Delete Team Roles" },
  { key: PermissionKey.TEAM_ROLE_MANAGE, label: "Manage Team Roles" },
  { key: PermissionKey.TEAM_PERMISSION_CREATE, label: "Create Team Permissions" },
  { key: PermissionKey.TEAM_PERMISSION_READ, label: "View Team Permissions" },
  { key: PermissionKey.TEAM_PERMISSION_UPDATE, label: "Update Team Permissions" },
  { key: PermissionKey.TEAM_PERMISSION_DELETE, label: "Delete Team Permissions" },
  { key: PermissionKey.TEAM_PERMISSION_VIEW, label: "View Permissions" },

  // Upload Management
  { key: PermissionKey.UPLOAD_CREATE, label: "Upload Files" },
  { key: PermissionKey.UPLOAD_READ, label: "View Uploaded Files" },
  { key: PermissionKey.UPLOAD_UPDATE, label: "Update Uploaded Files" },
  { key: PermissionKey.UPLOAD_DELETE, label: "Delete Uploaded Files" },

  // Marketing
  { key: PermissionKey.MARKETING_CREATE, label: "Create Marketing Content" },
  { key: PermissionKey.MARKETING_READ, label: "View Marketing Content" },
  { key: PermissionKey.MARKETING_UPDATE, label: "Update Marketing Content" },
  { key: PermissionKey.MARKETING_DELETE, label: "Delete Marketing Content" },
  { key: PermissionKey.MARKETING_CAMPAIGN_CREATE, label: "Create Marketing Campaigns" },
  { key: PermissionKey.MARKETING_CAMPAIGN_READ, label: "View Marketing Campaigns" },
  { key: PermissionKey.MARKETING_CAMPAIGN_UPDATE, label: "Update Marketing Campaigns" },
  { key: PermissionKey.MARKETING_CAMPAIGN_DELETE, label: "Delete Marketing Campaigns" },
  { key: PermissionKey.MARKETING_CAMPAIGN_TRIGGER, label: "Trigger Marketing Campaigns" },

  // Contact Lists
  { key: PermissionKey.MARKETING_CONTACT_LIST_CREATE, label: "Create Contact Lists" },
  { key: PermissionKey.MARKETING_CONTACT_LIST_READ, label: "View Contact Lists" },
  { key: PermissionKey.MARKETING_CONTACT_LIST_UPDATE, label: "Update Contact Lists" },
  { key: PermissionKey.MARKETING_CONTACT_LIST_DELETE, label: "Delete Contact Lists" },

  // Payroll Management
  { key: PermissionKey.PAYROLL_CREATE, label: "Add Payroll Employees" },
  { key: PermissionKey.PAYROLL_READ, label: "View Payroll Data" },
  { key: PermissionKey.PAYROLL_UPDATE, label: "Update Payroll Information" },
  { key: PermissionKey.PAYROLL_DELETE, label: "Remove Payroll Employees" },
  { key: PermissionKey.PAYROLL_PROCESS, label: "Process Payroll Payments" },
  { key: PermissionKey.PAYROLL_REPORTS, label: "View Payroll Reports" },
];
