export type Permission = {
  key: string;
  label: string;
};

export const permissions: Permission[] = [
  // System Permissions
  { key: "system.admin", label: "System Administration" },
  { key: "admin.users", label: "Manage Users" },

  // Event Management
  { key: "events.create", label: "Create Events" },
  { key: "events.read", label: "View Events" },
  { key: "events.update", label: "Edit Events" },
  { key: "events.delete", label: "Delete Events" },
  { key: "events.checkin", label: "Check-in Tickets" },

  // Event Categories
  { key: "events.categories.create", label: "Create Event Categories" },
  { key: "events.categories.update", label: "Update Event Categories" },
  { key: "events.categories.delete", label: "Delete Event Categories" },

  // Ticket Management
  { key: "events.tickets.read", label: "View Event Tickets" },
  { key: "events.tickets.update", label: "Update Event Tickets" },
  { key: "events.tickets.comp", label: "Create Comp Tickets" },
  { key: "events.tickets.walkin", label: "Create Walk-in Tickets" },

  // Promo Codes
  { key: "events.promos.create", label: "Create Promo Codes" },
  { key: "events.promos.read", label: "View Promo Codes" },
  { key: "events.promos.update", label: "Update Promo Codes" },
  { key: "events.promos.delete", label: "Delete Promo Codes" },

  // Sales & Financial Data
  { key: "sales.read", label: "View Sales Data" },
  { key: "sales.refund", label: "Process Refunds" },
  { key: "payments.payouts", label: "Manage Payouts" },
  { key: "payments.refunds", label: "Process Payment Refunds" },
  { key: "payments.simulate", label: "Simulate Payments" },

  // Analytics
  { key: "analytics.read", label: "View Analytics" },
  { key: "analytics.export", label: "Export Analytics" },

  // Customer Management
  { key: "customers.read", label: "View Customers" },
  { key: "customers.restrict", label: "Restrict Customers" },

  // Organizer Profile
  { key: "organizer.profile.read", label: "View Organizer Profile" },
  { key: "organizer.profile.update", label: "Update Organizer Profile" },
  { key: "organizer.stats.read", label: "View Organizer Statistics" },

  // Team Management
  { key: "team.read", label: "View Team Members" },
  { key: "team.manage", label: "Manage Team Members" },
  { key: "team.roles.manage", label: "Manage Roles" },
  { key: "team.permissions.view", label: "View Permissions" },

  // Upload Management
  { key: "uploads.create", label: "Upload Files" },

  // Marketing
  { key: "marketing.campaigns.trigger", label: "Trigger Marketing Campaigns" },

  // Legacy/Backward Compatibility Permissions
  { key: "event:create", label: "Create Events (Legacy)" },
  { key: "event:view", label: "View Events (Legacy)" },
  { key: "event:edit", label: "Edit Events (Legacy)" },
  { key: "event:delete", label: "Delete Events (Legacy)" },
  { key: "ticket:checkin", label: "Check-in Tickets (Legacy)" },
  { key: "finance:view", label: "View Financial Data (Legacy)" },
  { key: "analytics:view", label: "View Analytics (Legacy)" },
];
