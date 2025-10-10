import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import { OrganizerService } from "@/db/services/organizer.service";
import StatusCodes from "@/config/status-codes";
import { OrganizerTopupsService } from "@/db/services/organizer-topups.service";

export const getOrganizerTopupHistoryHandler = factory.createHandlers(
  PermissionGuards.payments.payouts.read(),
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid(),
    }),
  ),
  customZValidator(
    "query",
    z.object({
      limit: z
        .string()
        .optional()
        .transform((val) => (val ? parseInt(val, 10) : 50)),
      offset: z
        .string()
        .optional()
        .transform((val) => (val ? parseInt(val, 10) : 0)),
    }),
  ),
  async (c) => {
    const { organizerId } = c.req.valid("param");
    const { limit, offset } = c.req.valid("query");

    try {
      const organizer = await OrganizerService.getById(organizerId);

      if (!organizer) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: "Organizer not found" }),
        });
      }

      // Get topup history
      const topups = await OrganizerTopupsService.getByOrganizerId(organizerId, {
        limit,
        offset,
      });

      // Get total count
      const totalCount = await OrganizerTopupsService.countByOrganizerId(organizerId);

      // Get stats
      const stats = await OrganizerTopupsService.getStats(organizerId);

      logger.audit("Topup history retrieved:", {
        module: "organizer",
        action: "handler:getOrganizerTopupHistory",
        organizerId,
        count: topups.length,
        totalCount,
      });

      return c.json({
        status: "success",
        payload: {
          topups: topups.map((topup) => ({
            id: topup.id,
            amount: topup.amount,
            currency: topup.currency,
            status: topup.status,
            note: topup.note,
            errorMessage: topup.errorMessage,
            createdAt: topup.createdAt,
          })),
          pagination: {
            total: totalCount,
            limit,
            offset,
            hasMore: offset + limit < totalCount,
          },
          stats,
        },
      });
    } catch (error) {
      logger.error("Error retrieving topup history:", {
        module: "organizer",
        action: "handler:getOrganizerTopupHistory",
        error,
        organizerId,
      });

      if (error instanceof HTTPException) {
        throw error;
      }

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Failed to retrieve topup history",
          errors: { history: "Unable to retrieve topup history" },
        }),
      });
    }
  },
);
