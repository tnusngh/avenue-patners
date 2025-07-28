import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { ContactListsService } from "@/db/services/contact-lists.service";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";

export const postOrganizerContactListHandler = factory.createHandlers(
  PermissionGuards.marketing.contactLists.create(),
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid(),
    }),
  ),
  customZValidator(
    "json",
    z.object({
      title: z.string().min(1, "Name is required"),
      description: z.string().optional(),
      contacts: z
        .object({
          userId: z.string().uuid().optional(),
          organizerCustomerId: z.string().uuid().optional(),
          firstName: z.string().min(1, "First name is required"),
          lastName: z.string().optional().nullable(),
          email: z.string().email("Invalid email format").optional().nullable().or(z.literal("")),
          phone: z.string().optional().nullable().or(z.literal("")),
        })
        .array()
        .min(1, "At least one contact is required"),
    }),
  ),
  async (c) => {
    const { organizerId } = c.req.valid("param");
    const { title, description, contacts } = c.req.valid("json");

    // Convert empty strings to null for email and phone fields
    const processedContacts = contacts.map((contact) => ({
      ...contact,
      email: contact.email === "" ? null : contact.email,
      phone: contact.phone === "" ? null : contact.phone,
    }));

    try {
      await ContactListsService.create({
        title,
        description,
        contacts: processedContacts,
        organizerId,
      });

      return c.json(
        {
          message: "Contact list created successfully",
        },
        {
          status: StatusCodes.HTTP_201_CREATED,
        },
      );
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error creating contact list", {
        error: err,
        module: "marketing",
        action: "handler:postOrganizerContactList",
        organizerId,
        payload: {
          title,
          description,
          contacts,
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
