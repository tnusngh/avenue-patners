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
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { ContactListsService } from "@/db/services/contact-lists.service";

export const postOrganizerContactListAddContactsHandler = factory.createHandlers(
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
  customZValidator(
    "json",
    z.object({
      contacts: z
        .object({
          userId: z.string().uuid().optional(),
          organizerCustomerId: z.string().uuid().optional(),
          name: z.string().min(1, "Name is required"),
          email: z.string().email("Invalid email format").optional(),
          phone: z.string().optional(),
          isSubscribed: z.boolean().optional().default(true),
        })
        .array()
        .min(1, "At least one contact is required"),
    }),
  ),
  async (c) => {
    const { organizerId, contactListId } = c.req.valid("param");
    const { contacts } = c.req.valid("json");

    try {
      // First verify the contact list belongs to the organizer
      const existingContactList = await ContactListsService.getById(contactListId);

      if (!existingContactList) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: "Contact list not found",
          }),
        });
      }

      if (existingContactList.organizerId !== organizerId) {
        throw new HTTPException(StatusCodes.HTTP_403_FORBIDDEN, {
          res: c.json({
            message: "Access denied",
          }),
        });
      }

      await ContactListsService.addContacts(contactListId, contacts);

      return c.json(
        {
          message: "Contacts added successfully",
        },
        {
          status: StatusCodes.HTTP_201_CREATED,
        },
      );
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error adding contacts to contact list", {
        error: err,
        module: "marketing",
        action: "handler:postOrganizerContactListAddContacts",
        organizerId,
        contactListId,
        payload: {
          contactsCount: contacts.length,
        },
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
