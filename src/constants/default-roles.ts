export const defaultRoles = [
  {
    name: "Manager",
    description: "Full access to all event and organizer features.",
    isDefault: true,
    permissions: ["event:view", "event:edit", "ticket:checkin", "finance:view", "analytics:view"],
  },
  {
    name: "Receptionist",
    description: "Can view events and check in tickets.",
    isDefault: true,
    permissions: ["event:view", "ticket:checkin"],
  },
  // ...add more roles as needed
];
