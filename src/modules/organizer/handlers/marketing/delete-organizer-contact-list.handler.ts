import { HTTPException } from "hono/http-exception";
import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { z } from "zod";
import { ContactListsService } from "@/db/services/contact-lists.service";

export const deleteOrganizerContactListHandler = factory.createHandlers(
  PermissionGuards.marketing.contactLists.delete(),
  customZValidator(
    "param",
    z.object({
      contactListId: z
        .string({ message: "Please enter contact list id" })
        .uuid({ message: "Please enter a valid id" }),
    }),
  ),
  async (c) => {
    const { contactListId } = c.req.valid("param");
    try {
      await ContactListsService.deleteById(contactListId);

      return c.json({
        message: "Contact list deleted successfully",
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error deleting contact list", {
        err,
        module: "marketing",
        action: "handler:deleteOrganizerContactList",
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal Server Error",
        }),
      });
    }
  },
);
