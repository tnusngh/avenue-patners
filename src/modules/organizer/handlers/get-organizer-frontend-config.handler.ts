import logger from "@/lib/logger";
import { enforceAuthMiddleware } from "@/middlewares/enforce-auth-middleware";
import factory from "@/lib/factory";
import { getUserMiddleware, customZValidator } from "@/middlewares";
import { RBACService } from "@/db/services/rbac.service";
import { OrganizerService } from "@/db/services/organizer.service";
import { UserRole } from "@/db/schema/user/users.db";
import { permissions, PermissionKey } from "@/constants/permissions";
import { z } from "zod";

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

      // Build tabs object conditionally based on organizer-level permissions
      const tabs: Record<string, any> = {};

      // Dashboard tab - uses organizer-level permissions
      const dashboardTab = {
        basicStats: organizerLevelPermissions.includes(PermissionKey.ORGANIZER_STATS_READ),
        upcomingEvents:
          organizerLevelPermissions.includes(PermissionKey.EVENT_READ) ||
          eventLevelPermissions.includes(PermissionKey.EVENT_READ),
        recentSales: organizerLevelPermissions.includes(PermissionKey.SALES_READ),
      };

      // Only include dashboard if user has at least one permission
      if (Object.values(dashboardTab).some((value) => value === true)) {
        tabs.dashboard = dashboardTab;
      }

      const eventsTab = {
        eventList:
          organizerLevelPermissions.includes(PermissionKey.EVENT_READ) ||
          eventLevelPermissions.includes(PermissionKey.EVENT_READ),
        sellTickets:
          organizerLevelPermissions.includes(PermissionKey.EVENT_TICKET_WALKIN) ||
          eventLevelPermissions.includes(PermissionKey.EVENT_TICKET_WALKIN),
      };

      if (Object.values(eventsTab).some((value) => value === true)) {
        tabs.events = eventsTab;
      }

      const walletTab = {
        stats: organizerLevelPermissions.includes(PermissionKey.PAYMENTS_PAYOUTS_READ),
        sales: organizerLevelPermissions.includes(PermissionKey.SALES_READ),
      };

      if (Object.values(walletTab).some((value) => value === true)) {
        tabs.wallet = walletTab;
      }

      const customersTab = {
        list: organizerLevelPermissions.includes(PermissionKey.CUSTOMER_READ),
      };

      if (Object.values(customersTab).some((value) => value === true)) {
        tabs.customers = customersTab;
      }

      const marketingTab = {
        campaigns: organizerLevelPermissions.includes(PermissionKey.MARKETING_CAMPAIGN_READ),
      };

      if (Object.values(marketingTab).some((value) => value === true)) {
        tabs.marketing = marketingTab;
      }

      const teamTab = {
        list: organizerLevelPermissions.includes(PermissionKey.TEAM_READ),
      };

      if (Object.values(teamTab).some((value) => value === true)) {
        tabs.team = teamTab;
      }

      const payrollTab = {
        list: organizerLevelPermissions.includes(PermissionKey.PAYROLL_READ),
      };

      if (Object.values(payrollTab).some((value) => value === true)) {
        tabs.payroll = payrollTab;
      }

      const analyticsTab = {
        analytics: organizerLevelPermissions.includes(PermissionKey.ANALYTICS_READ),
      };

      if (Object.values(analyticsTab).some((value) => value === true)) {
        tabs.analytics = analyticsTab;
      }

      const reportsTab = {
        sales: organizerLevelPermissions.includes(PermissionKey.SALES_READ),
      };

      if (Object.values(reportsTab).some((value) => value === true)) {
        tabs.reports = reportsTab;
      }

      const profileTab = {
        profile: organizerLevelPermissions.includes(PermissionKey.ORGANIZER_PROFILE_READ),
      };

      if (Object.values(profileTab).some((value) => value === true)) {
        tabs.profile = profileTab;
      }

      return c.json({
        message: "Organizer frontend configuration fetched successfully",
        payload: {
          tabs,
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
