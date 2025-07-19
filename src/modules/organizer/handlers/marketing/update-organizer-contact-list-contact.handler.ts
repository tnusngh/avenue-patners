import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { ContactListsService } from "@/db/services/contact-lists.service";

export const updateOrganizerContactListContactHandler = factory.createHandlers(
  PermissionGuards.marketing.contactLists.update(),
  customZValidator(
    "json",
    z.object({
      contactId: z
        .string({ message: "Please enter contact id" })
        .uuid({ message: "Please enter a valid id" }),
      firstName: z.string({ message: "Please enter first name" }).optional(),
      lastName: z.string({ message: "Please enter last name" }).optional(),
      email: z
        .string({ message: "Please enter email" })
        .email({ message: "Please enter a valid email" })
        .optional(),
      phone: z.string({ message: "Please enter phone number" }).optional(),
    }),
  ),

  async (c) => {
    const { contactId, firstName, lastName, email, phone } = c.req.valid("json");
    try {
      await ContactListsService.updateContact(contactId, {
        firstName,
        lastName,
        email,
        phone,
      });

      return c.json({
        message: "Contact updated successfully",
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error updating contact list contact", {
        error: err,
        module: "marketing",
        action: "handler:updateOrganizerContactListContact",
        contactId,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal Server Error",
        }),
      });
    }
  },
);
