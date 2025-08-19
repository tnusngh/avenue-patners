import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { ContactListsService } from "@/db/services/contact-lists.service";
import { OrganizerCustomersService } from "@/db/services/organizer-customers.service";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";

export const postOrganizerContactListAddContactsHandler = factory.createHandlers(
  PermissionGuards.marketing.contactLists.create(),
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid(),
      contactListId: z.string().uuid(),
    }),
  ),
  customZValidator(
    "json",
    z.object({
      contacts: z
        .object({
          userId: z.string().uuid().optional(),
          organizerCustomerId: z.string().uuid().optional(),
          firstName: z.string().min(1, "First name is required"),
          lastName: z.string().optional(),
          email: z.string().email("Invalid email format").optional(),
          phone: z.string().optional(),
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

      // Create organizer customers for each contact
      for (const contact of contacts) {
        try {
          await OrganizerCustomersService.createOrLinkFromContact(
            {
              firstName: contact.firstName,
              lastName: contact.lastName || null,
              email: contact.email || null,
              phone: contact.phone || null,
            },
            organizerId,
          );
        } catch (err) {
          logger.warn("Failed to create organizer customer for contact", {
            module: "marketing",
            action: "handler:postOrganizerContactListAddContacts",
            contact,
            organizerId,
            error: err,
          });
          // Continue with other contacts even if one fails
        }
      }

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
