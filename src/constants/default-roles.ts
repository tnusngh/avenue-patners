export const defaultRoles = [
  {
    name: "Administrator",
    description: "Full access to all event and organizer features.",
    isDefault: true,
    permissions: [
      "admin.system", // This permission allows the user to bypass all permission checks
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
      "events.categories.create",
      "events.categories.update",
      "events.promos.create",
      "events.promos.read",
      "sales.read",
      "analytics.read",
      "customers.read",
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
