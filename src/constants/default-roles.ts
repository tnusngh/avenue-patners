export const defaultRoles = [
  {
    name: "Manager",
    description: "Full access to all event and organizer features.",
    isDefault: true,
    permissions: [
      "events.create",
      "events.read", 
      "events.update",
      "events.delete",
      "events.checkin",
      "events.tickets.comp",
      "events.promos.create",
      "events.promos.read",
      "events.promos.update",
      "sales.read",
      "sales.refund",
      "analytics.read",
      "analytics.export",
      "team.read",
      "team.manage",
      "customers.read",
      "customers.restrict",
      "payments.payouts"
    ],
  },
  {
    name: "Event Coordinator",
    description: "Can manage events and basic operations.",
    isDefault: true,
    permissions: [
      "events.create",
      "events.read",
      "events.update",
      "events.checkin",
      "events.promos.create",
      "events.promos.read",
      "sales.read",
      "analytics.read",
      "customers.read"
    ],
  },
  {
    name: "Receptionist",
    description: "Can view events and check in tickets.",
    isDefault: true,
    permissions: ["events.read", "events.checkin", "customers.read"],
  },
  {
    name: "Sales Analyst",
    description: "Can view sales data and analytics.",
    isDefault: true,
    permissions: ["events.read", "sales.read", "analytics.read", "analytics.export"],
  },

];
