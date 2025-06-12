import factory from "@/lib/factory";
import {
  customZValidator,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  getUserMiddleware,
} from "@/middlewares";
import { z } from "zod";
import { enforceSameOrganizer } from "@/middlewares/enforce-same-organizer.middleware";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import { OrganizerService } from "@/db/services/organizer.service";
import StatusCodes from "@/config/status-codes";
import Stripe from "@/lib/stripe";

export const getOrganizerWalletAnalytics = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid(),
    }),
  ),
  enforceSameOrganizer("params", "organizerId"),
  async (c) => {
    const { organizerId } = c.req.valid("param");
    try {
      const organizer = await OrganizerService.getById(organizerId);

      if (!organizer) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: "Organizer not found" }),
        });
      }

      const stripe = new Stripe();
      const stripeBalance = await stripe.getConnectAccountBalance(organizer.stripeAccountId);
      const balance = stripeBalance?.available[0].amount || 0; // There is an array in balance for multiple currencies. We are taking the first one

      return c.json({
        message: "Organizer wallet basic details fetched successfully",
        payload: {
          totalRevenue: organizer?.analytics?.totalRevenueAmount,
          totalRefundAmount: organizer?.analytics?.totalRefundAmount,
          balance,
        },
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error getting organizer wallet basic details", {
        module: "organizer",
        action: "handler:getOrganizerWalletAnalytics",
        error: err,
        organizerId: organizerId,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
