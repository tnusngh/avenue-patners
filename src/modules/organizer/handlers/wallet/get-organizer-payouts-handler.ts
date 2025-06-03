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
import { PayoutsService } from "@/db/services/payouts.service";
import StatusCodes from "@/config/status-codes";

export const getOrganizerPayoutsHandler = factory.createHandlers(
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
      const payouts = await PayoutsService.getByOrganizerId(organizerId, {
        serialize: true,
      });

      return c.json({
        message: "Organizer payouts fetched successfully",
        payload: payouts,
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error getting organizer payouts:", {
        module: "organizer",
        action: "handler:getOrganizerPayouts",
        error: err,
        organizerId: organizerId,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        message: "Internal server error",
      });
    }
  },
);
