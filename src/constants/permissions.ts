export type Permission = {
  key: string;
  label: string;
};
export const permissions = [
  // Event permissions
  { key: "events.read", label: "View Events" },
  { key: "events.create", label: "Create Events" },
  { key: "events.update", label: "Edit Events" },
  { key: "events.delete", label: "Delete Events" },
  { key: "events.checkin", label: "Check-in Tickets" },
  { key: "events.categories.create", label: "Create Event Categories" },
  { key: "events.categories.update", label: "Update Event Categories" },
  { key: "events.categories.delete", label: "Delete Event Categories" },
  { key: "events.promos.create", label: "Create Event Promos" },
  { key: "events.promos.read", label: "View Event Promos" },
  { key: "events.promos.update", label: "Update Event Promos" },
  { key: "events.tickets.comp", label: "Create Comp Tickets" },
  { key: "events.tickets.read", label: "View Event Tickets" },
  { key: "events.tickets.update", label: "Update Event Tickets" },

  // Sales permissions
  { key: "sales.read", label: "View Sales Data" },
  { key: "sales.refund", label: "Process Refunds" },

  // Analytics permissions
  { key: "analytics.read", label: "View Analytics" },
  { key: "analytics.export", label: "Export Analytics" },

  // Team management permissions
  { key: "team.read", label: "View Team Members" },
  { key: "team.manage", label: "Manage Team" },

  // Customer permissions
  { key: "customers.read", label: "View Customers" },
  { key: "customers.restrict", label: "Restrict Customers" },

  // Payment permissions
  { key: "payments.payouts", label: "Manage Payouts" },
  { key: "payments.refunds", label: "Process Payment Refunds" },
  { key: "payments.simulate", label: "Simulate Payments" },

  // Admin permissions
  { key: "admin.users", label: "Manage Users" },
  { key: "admin.system", label: "System Administration" }, // This permission allows the user to bypass all permission checks

  // Upload permissions
  { key: "uploads.create", label: "Upload Files" },

  // Organizer-specific permissions
  { key: "organizer.profile.read", label: "View Organizer Profile" },
  { key: "organizer.profile.update", label: "Update Organizer Profile" },
  { key: "organizer.stats.read", label: "View Organizer Statistics" },

  { key: "marketing.campaigns.trigger", label: "Trigger Marketing Campaigns" },
];
