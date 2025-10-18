import logger from "@/lib/logger";
import { enforceAuthMiddleware } from "@/middlewares/enforce-auth-middleware";
import factory from "@/lib/factory";
import { customZValidator, getUserMiddleware } from "@/middlewares";
import { RBACService } from "@/db/services/rbac.service";
import { OrganizerService } from "@/db/services/organizer.service";
import { UserRole } from "@/db/schema/user/users.db";
import { PermissionKey, permissions } from "@/constants/permissions";
import { z } from "zod";

/**
 * Recursively remove keys that have no meaningful data:
 * - false, null, undefined
 * - empty strings
 * - empty arrays
 * - empty objects (after pruning children)
 * Returns the pruned object/array/primitive or undefined if it becomes empty.
 */
function deepPrune(value: unknown): unknown {
  // Primitives
  if (value === null || value === undefined) return undefined;
  if (typeof value === "boolean") return value ? true : undefined;
  if (typeof value === "string") return value.trim() === "" ? undefined : value;
  if (typeof value !== "object") return value; // numbers, bigint, symbol, function

  // Arrays
  if (Array.isArray(value)) {
    const prunedArr = value.map((item) => deepPrune(item)).filter((item) => item !== undefined);
    return prunedArr.length > 0 ? prunedArr : undefined;
  }

  // Objects
  const input = value as Record<string, unknown>;
  const prunedObj: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    const prunedVal = deepPrune(v);
    if (prunedVal !== undefined) {
      prunedObj[k] = prunedVal;
    }
  }
  return Object.keys(prunedObj).length > 0 ? prunedObj : undefined;
}

/**
 * This function will check if the user has required permission
 * @param organizerLevelPermissions organizer level permissions assigned to a user
 * @param eventLevelPermissions event level permissions assigned to a user
 * @param permission the permission which needs to be checked
 * @param level level on this the permission will be checked
 */
function hasPermission(
  organizerLevelPermissions: PermissionKey[],
  eventLevelPermissions: PermissionKey[],
  permission: PermissionKey,
  level: "organizer" | "event",
) {
  if (organizerLevelPermissions.includes(PermissionKey.SYSTEM_ADMIN)) {
    return true;
  }

  if (level === "organizer" && organizerLevelPermissions.includes(permission)) {
    return true;
  }

  if (level === "event" && eventLevelPermissions.includes(permission)) {
    return true;
  }

  return false;
}

/**
 * Helper function to check if user has permission at either organizer or event level
 */
function hasPermissionAtAnyLevel(
  organizerLevelPermissions: PermissionKey[],
  eventLevelPermissions: PermissionKey[],
  permission: PermissionKey,
) {
  return (
    hasPermission(organizerLevelPermissions, eventLevelPermissions, permission, "organizer") ||
    hasPermission(organizerLevelPermissions, eventLevelPermissions, permission, "event")
  );
}

// Route parameter schema
const organizerIdParamSchema = z.object({
  organizerId: z.string().uuid("Invalid organizer ID format"),
});

/**
 * Handler to get frontend configuration for organizer members based on RBAC permissions
 * Returns which tabs and features should be visible to the current user
 */
export const getOrganizerFrontendConfigHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  customZValidator("param", organizerIdParamSchema),
  async (c) => {
    try {
      const user = c.var.user;
      const { organizerId } = c.req.valid("param");

      let organizerLevelPermissions: PermissionKey[] = [];
      let eventLevelPermissions: PermissionKey[] = [];

      // Super admins have all permissions
      if (user.role === UserRole.SUPER_ADMIN) {
        organizerLevelPermissions = permissions.map((p) => p.key);
      } else {
        // Check if user is the owner of the organizer
        const organizer = await OrganizerService.getById(organizerId);

        if (organizer?.userId === user.id) {
          // Owner has all permissions at organizer level
          organizerLevelPermissions = permissions.map((p) => p.key);
        } else {
          // Get organizer-level permissions only (not event-specific)
          // This fetches permissions from organizerMembersTable (parent table)
          const roles = await RBACService.getUserRoles({
            userId: user.id,
            organizerId: organizerId,
            eventId: null, // Don't include event-specific roles
          });

          // Extract permissions from organizer-level roles
          const organizerPermissionsSet = new Set<PermissionKey>();

          roles.forEach((roleAssignment) => {
            // Check if this is an organizer-level assignment (not event-specific)
            if (!("eventId" in roleAssignment.assignment) || !roleAssignment.assignment.eventId) {
              roleAssignment.role.permissions
                .filter((perm) => perm.state === "active")
                .forEach((perm) => organizerPermissionsSet.add(perm.permissionKey));
            }
          });

          organizerLevelPermissions = Array.from(organizerPermissionsSet);

          // Get event-level permissions
          // Fetch all roles including event-specific ones
          const allRoles = await RBACService.getUserRoles({
            userId: user.id,
            organizerId: organizerId,
            eventId: undefined, // Get all roles including event-specific
          });

          // Extract permissions from event-level roles
          const eventPermissionsSet = new Set<PermissionKey>();

          allRoles.forEach((roleAssignment) => {
            // Check if this is an event-level assignment (event-specific)
            if ("eventId" in roleAssignment.assignment && roleAssignment.assignment.eventId) {
              roleAssignment.role.permissions
                .filter((perm) => perm.state === "active")
                .forEach((perm) => eventPermissionsSet.add(perm.permissionKey));
            }
          });

          eventLevelPermissions = Array.from(eventPermissionsSet);
        }
      }

      // Build tabs object conditionally based on permissions using hasPermission function
      const tabs: Record<string, any> = {};

      // Dashboard tab - uses organizer-level permissions
      const dashboardTab = {
        basicStats: hasPermission(
          organizerLevelPermissions,
          eventLevelPermissions,
          PermissionKey.ORGANIZER_STATS_READ,
          "organizer",
        ),
        upcomingEvents: hasPermissionAtAnyLevel(
          organizerLevelPermissions,
          eventLevelPermissions,
          PermissionKey.EVENT_READ,
        ),
        recentSales: {
          list: hasPermission(
            organizerLevelPermissions,
            eventLevelPermissions,
            PermissionKey.SALES_READ,
            "organizer",
          ),
          actions: {
            resendEmail: hasPermissionAtAnyLevel(
              organizerLevelPermissions,
              eventLevelPermissions,
              PermissionKey.EVENT_TICKET_EMAIL,
            ),
            checkin: hasPermissionAtAnyLevel(
              organizerLevelPermissions,
              eventLevelPermissions,
              PermissionKey.EVENT_CHECKIN,
            ),
            refund: hasPermissionAtAnyLevel(
              organizerLevelPermissions,
              eventLevelPermissions,
              PermissionKey.SALES_REFUND,
            ),
          },
        },
      };

      // Only include dashboard if user has at least one permission
      if (Object.values(dashboardTab).some((value) => value === true)) {
        tabs.dashboard = dashboardTab;
      }

      const eventsTab = {
        eventList: {
          list: hasPermissionAtAnyLevel(
            organizerLevelPermissions,
            eventLevelPermissions,
            PermissionKey.EVENT_READ,
          ),
          actions: {
            editEvent: hasPermissionAtAnyLevel(
              organizerLevelPermissions,
              eventLevelPermissions,
              PermissionKey.EVENT_UPDATE,
            ),
            duplicateEvent: hasPermission(
              organizerLevelPermissions,
              eventLevelPermissions,
              PermissionKey.EVENT_CREATE,
              "organizer",
            ),
            deactivateEvent: hasPermissionAtAnyLevel(
              organizerLevelPermissions,
              eventLevelPermissions,
              PermissionKey.EVENT_CREATE,
            ),
          },
        },
        sellTickets: hasPermissionAtAnyLevel(
          organizerLevelPermissions,
          eventLevelPermissions,
          PermissionKey.EVENT_TICKET_WALKIN,
        ),
        editEvent: hasPermissionAtAnyLevel(
          organizerLevelPermissions,
          eventLevelPermissions,
          PermissionKey.EVENT_UPDATE,
        ),
        trackingLinks: {
          list: hasPermissionAtAnyLevel(
            organizerLevelPermissions,
            eventLevelPermissions,
            PermissionKey.EVENT_TRACKING_LINK_READ,
          ),
          create: hasPermissionAtAnyLevel(
            organizerLevelPermissions,
            eventLevelPermissions,
            PermissionKey.EVENT_TRACKING_LINK_CREATE,
          ),
        },
        sales: {
          list: hasPermissionAtAnyLevel(
            organizerLevelPermissions,
            eventLevelPermissions,
            PermissionKey.SALES_READ,
          ),
          actions: {
            resendEmail: hasPermissionAtAnyLevel(
              organizerLevelPermissions,
              eventLevelPermissions,
              PermissionKey.EVENT_TICKET_EMAIL,
            ),
            checkin: hasPermissionAtAnyLevel(
              organizerLevelPermissions,
              eventLevelPermissions,
              PermissionKey.EVENT_CHECKIN,
            ),
            refund: hasPermissionAtAnyLevel(
              organizerLevelPermissions,
              eventLevelPermissions,
              PermissionKey.SALES_REFUND,
            ),
          },
        },
        analytics: {
          view: hasPermissionAtAnyLevel(
            organizerLevelPermissions,
            eventLevelPermissions,
            PermissionKey.ANALYTICS_READ,
          ),
        },
      };

      if (Object.values(eventsTab).some((value) => value === true)) {
        tabs.events = eventsTab;
      }

      const walletTab = {
        stats: hasPermission(
          organizerLevelPermissions,
          eventLevelPermissions,
          PermissionKey.PAYMENTS_PAYOUTS_READ,
          "organizer",
        ),
        sales: hasPermission(
          organizerLevelPermissions,
          eventLevelPermissions,
          PermissionKey.SALES_READ,
          "organizer",
        ),
      };

      if (Object.values(walletTab).some((value) => value === true)) {
        tabs.wallet = walletTab;
      }

      const customersTab = {
        list: hasPermission(
          organizerLevelPermissions,
          eventLevelPermissions,
          PermissionKey.CUSTOMER_READ,
          "organizer",
        ),
      };

      if (Object.values(customersTab).some((value) => value === true)) {
        tabs.customers = customersTab;
      }

      const marketingTab = {
        campaigns: hasPermission(
          organizerLevelPermissions,
          eventLevelPermissions,
          PermissionKey.MARKETING_CAMPAIGN_READ,
          "organizer",
        ),
      };

      if (Object.values(marketingTab).some((value) => value === true)) {
        tabs.marketing = marketingTab;
      }

      const teamTab = {
        list: hasPermission(
          organizerLevelPermissions,
          eventLevelPermissions,
          PermissionKey.TEAM_READ,
          "organizer",
        ),
      };

      if (Object.values(teamTab).some((value) => value === true)) {
        tabs.team = teamTab;
      }

      const payrollTab = {
        list: hasPermission(
          organizerLevelPermissions,
          eventLevelPermissions,
          PermissionKey.PAYROLL_READ,
          "organizer",
        ),
      };

      if (Object.values(payrollTab).some((value) => value === true)) {
        tabs.payroll = payrollTab;
      }

      const analyticsTab = {
        view: hasPermission(
          organizerLevelPermissions,
          eventLevelPermissions,
          PermissionKey.ANALYTICS_READ,
          "organizer",
        ),
      };

      if (Object.values(analyticsTab).some((value) => value === true)) {
        tabs.analytics = analyticsTab;
      }

      const reportsTab = {
        sales: hasPermission(
          organizerLevelPermissions,
          eventLevelPermissions,
          PermissionKey.SALES_READ,
          "organizer",
        ),
      };

      if (Object.values(reportsTab).some((value) => value === true)) {
        tabs.reports = reportsTab;
      }

      const profileTab = {
        view: hasPermission(
          organizerLevelPermissions,
          eventLevelPermissions,
          PermissionKey.ORGANIZER_PROFILE_READ,
          "organizer",
        ),
      };

      if (Object.values(profileTab).some((value) => value === true)) {
        tabs.profile = profileTab;
      }

      // Deep prune the tabs to remove empty/falsey nested keys (e.g., trackingLinks when all inside are false)
      const prunedTabs = (deepPrune(tabs) as Record<string, unknown> | undefined) ?? {};

      return c.json({
        message: "Organizer frontend configuration fetched successfully",
        payload: {
          ...prunedTabs,
        },
      });
    } catch (err) {
      logger.error("Failed to fetch frontend configuration", {
        module: "organizer",
        error: err,
        action: "handler:getOrganizerFrontendConfigHandler",
      });
      return c.json({ error: "Internal server error" }, 500);
    }
  },
);
