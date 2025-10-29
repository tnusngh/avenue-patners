import factory from "@/lib/factory";
import { customZValidator, enforceAuthMiddleware } from "@/middlewares";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { EventService } from "@/db/services/event.service";
// import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";

export const getAllOrganizerEventsHandler = factory.createHandlers(
  // PermissionGuards.events.read(),
  enforceAuthMiddleware,
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid(),
    }),
  ),
  customZValidator(
    "query",
    z.object({
      page: z
        .string()
        .transform((val) => parseInt(val))
        .optional(),
      limit: z
        .string()
        .transform((val) => parseInt(val))
        .optional(),
      searchQuery: z.string().optional(),
      filter: z.enum(["upcoming", "deactivated", "past", "all", "drafts"]).optional(),
      sortBy: z
        .enum(["startDate", "updatedAt", "revenue", "ticketsSold", "eventName"])
        .optional()
        .default("startDate"),
      sortOrder: z.enum(["asc", "desc"]).optional().default("asc"),
    }),
  ),
  async (c) => {
    try {
      const { organizerId } = c.req.valid("param");
      const { page, limit, searchQuery, filter, sortBy, sortOrder } = c.req.valid("query");
      const user = c.var.user; // Get the current user from context

      // Determine the effective sort order based on filter
      // For past events, use desc order; for others, use asc order by default
      let effectiveSortOrder = sortOrder;
      if (filter === "past") {
        effectiveSortOrder = "desc";
      } else if (filter === "upcoming" || filter === "all") {
        effectiveSortOrder = effectiveSortOrder || "asc";
      }

      const result = await EventService.getAllByOrganizerId(organizerId, {
        serialize: true,
        searchQuery,
        limit,
        page,
        filter,
        sortBy,
        sortOrder: effectiveSortOrder,
        userId: user?.id, // Pass userId for RBAC filtering
        userRole: user?.role, // Pass userRole for super admin bypass
      });

      return c.json({
        message: "Organizer events fetched successfully",
        payload: {
          events: result.events,
          meta: { pagination: result.pagination, counts: result.counts },
        },
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error fetching organizer events:", {
        module: "organizer",
        action: "handler:getAllOrganizerEventsHandler",
        error: err,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal Server Error" }),
      });
    }
  },
);
