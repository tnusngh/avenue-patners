import factory from "@/lib/factory";
import {
  customZValidator,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  enforceSameOrganizer,
  getUserMiddleware,
} from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import logger from "../../../../lib/logger";
import StatusCodes from "../../../../config/status-codes";
import { ContactListsService } from "../../../../db/services/contact-lists.service";

export const getAllOrganizerMarketingList = factory.createHandlers(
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
      const contactsList = await ContactListsService.getByOrganizerId(organizerId, {
        serialize: true,
      });

      return c.json({
        message: "Successfully fetched all organizer marketing lists",
        payload: contactsList,
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error fetching all organizer marketing lists", {
        error: err,
        organizerId,
        module: "marketing",
        action: "handler:getAllOrganizerMarketingList",
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal Server Error",
        }),
      });
    }
  },
);
