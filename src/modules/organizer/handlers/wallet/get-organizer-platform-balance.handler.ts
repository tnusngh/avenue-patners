import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import { OrganizerService } from "@/db/services/organizer.service";
import StatusCodes from "@/config/status-codes";
import { OrganizerPlatformBalanceService } from "@/db/services/organizer-platform-balance.service";

/**
 * Get organizer's platform balance
 *
 * @route GET /organizer/:organizerId/wallet/platform-balance
 * @access Requires payouts.read permission
 */
export const getOrganizerPlatformBalanceHandler = factory.createHandlers(
  PermissionGuards.payments.payouts.read(),
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid(),
    }),
  ),
  async (c) => {
    const { organizerId } = c.req.valid("param");

    try {
      // Get organizer
      const organizer = await OrganizerService.getById(organizerId);
      if (!organizer) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: "Organizer not found" }),
        });
      }

      // Get platform balance
      const balanceRecord = await OrganizerPlatformBalanceService.getBalanceRecord(organizerId);

      logger.info("Retrieved platform balance:", {
        module: "organizer",
        action: "handler:getOrganizerPlatformBalance",
        organizerId,
        balance: balanceRecord.balance,
      });

      return c.json(
        {
          message: "Platform balance retrieved successfully",
          payload: {
            balance: balanceRecord.balance,
            currency: balanceRecord.currency,
            organizerId: balanceRecord.organizerId,
            updatedAt: balanceRecord.updatedAt,
          },
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }

      logger.error("Error in getOrganizerPlatformBalanceHandler:", {
        module: "organizer",
        action: "handler:getOrganizerPlatformBalance",
        error,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
