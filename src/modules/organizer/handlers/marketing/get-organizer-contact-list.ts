import factory from "@/lib/factory";
import {
  customZValidator,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  enforceSameOrganizer,
  getUserMiddleware,
} from "../../../../middlewares";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import logger from "../../../../lib/logger";
import StatusCodes from "../../../../config/status-codes";
import { ContactListsService } from "../../../../db/services/contact-lists.service";

export const getOrganizerContactList = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid(),
      contactListId: z.string().uuid(),
    }),
  ),
  enforceSameOrganizer("params", "organizerId"),
  async (c) => {
    const { organizerId, contactListId } = c.req.valid("param");
    try {
      const contactList = await ContactListsService.getById(contactListId, {
        serialize: true,
        withContacts: true,
      });

      if (!contactList) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: "Contact list not found",
          }),
        });
      }

      return c.json({
        message: "Successfully fetched organizer contact list",
        payload: contactList,
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error fetching organizer contact list", {
        error: err,
        organizerId,
        contactListId,
        module: "marketing",
        action: "handler:getOrganizerContactList",
      });
      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal Server Error",
        }),
      });
    }
  },
);
