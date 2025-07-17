import { PermissionKey } from "./permissions";

export const defaultRoles = [
  {
    name: "Administrator",
    description: "Full access to all event and organizer features.",
    isDefault: true,
    permissions: [
      PermissionKey.SYSTEM_ADMIN, // This permission allows the user to bypass all permission checks
    ],
  },
  {
    name: "Event Coordinator",
    description: "Can manage events and basic operations.",
    isDefault: true,
    permissions: [
      PermissionKey.EVENT_CREATE,
      PermissionKey.EVENT_READ,
      PermissionKey.EVENT_UPDATE,
      PermissionKey.EVENT_CHECKIN,
      PermissionKey.EVENT_CATEGORY_CREATE,
      PermissionKey.EVENT_CATEGORY_UPDATE,
      PermissionKey.EVENT_PROMO_CREATE,
      PermissionKey.EVENT_PROMO_READ,
      PermissionKey.SALES_READ,
      PermissionKey.ANALYTICS_READ,
      PermissionKey.CUSTOMER_READ,
    ],
  },
  {
    name: "Receptionist",
    description: "Can view events and check in tickets.",
    isDefault: true,
    permissions: [
      PermissionKey.EVENT_READ,
      PermissionKey.EVENT_CHECKIN,
      PermissionKey.CUSTOMER_READ,
    ],
  },
  {
    name: "Sales Analyst",
    description: "Can view sales data and analytics.",
    isDefault: true,
    permissions: [
      PermissionKey.EVENT_READ,
      PermissionKey.SALES_READ,
      PermissionKey.ANALYTICS_READ,
      PermissionKey.ANALYTICS_EXPORT,
    ],
  },
];
