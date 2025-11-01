import factory from "@/lib/factory";
import { customZValidator, enforceAuthMiddleware, getUserMiddleware } from "@/middlewares";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { PermissionKey, permissions } from "@/constants/permissions";
import { UserRole } from "@/db/schema";
import { RBACService } from "@/db/services/rbac.service";
import { deepPruneObject, hasPermission, hasPermissionAtAnyLevel } from "@/lib/helpers";

export const getOrganizerAppConfigHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid("Please enter a valid organizer ID"),
    }),
  ),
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
        // Get all permissions using the new service
        const allPermissions = await RBACService.getAllUserPermissions({
          userId: user.id,
          organizerId,
        });

        // Set organizer level permissions
        organizerLevelPermissions = allPermissions.organizerPermissions;

        // Combine all event-level permissions into a single array
        // This ensures backward compatibility with the existing permission checks
        const eventPermissionSet = new Set<PermissionKey>();
        Object.values(allPermissions.eventPermissions).forEach((eventPerms) => {
          eventPerms.forEach((perm) => eventPermissionSet.add(perm));
        });
        eventLevelPermissions = Array.from(eventPermissionSet);
      }

      const tabs: Record<string, any> = {};

      const dashboardTab = {
        basicStats: hasPermission(
          organizerLevelPermissions,
          eventLevelPermissions,
          PermissionKey.ORGANIZER_STATS_READ,
          "organizer",
        ),
        transactions: hasPermission(
          organizerLevelPermissions,
          eventLevelPermissions,
          PermissionKey.SALES_READ,
          "organizer",
        ),
      };

      // Only include dashboard if user has at least one permission
      if (Object.values(dashboardTab).some((value) => value === true)) {
        tabs.dashboard = dashboardTab;
      }

      const eventsTab = {
        list: hasPermissionAtAnyLevel(
          organizerLevelPermissions,
          eventLevelPermissions,
          PermissionKey.EVENT_READ,
        ),
      };

      if (Object.values(eventsTab).some((value) => value === true)) {
        tabs.events = eventsTab;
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

      const checkinTab = {
        checkin: hasPermissionAtAnyLevel(
          organizerLevelPermissions,
          eventLevelPermissions,
          PermissionKey.EVENT_CHECKIN,
        ),
      };

      if (Object.values(checkinTab).some((value) => value === true)) {
        tabs.checkin = checkinTab;
      }

      // Deep prune the tabs to remove empty/falsey nested keys (e.g., trackingLinks when all inside are false)
      const prunedTabs = (deepPruneObject(tabs) as Record<string, unknown> | undefined) ?? {};

      return c.json({
        message: "Organizer mobile configuration fetched successfully",
        payload: {
          ...prunedTabs,
        },
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error fetching organizer mobile config", {
        action: "handler:getOrganizerMobileConfig",
        module: "organizer",
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
