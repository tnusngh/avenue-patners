import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { ContactListsService } from "@/db/services/contact-lists.service";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";

export const getOrganizerContactList = factory.createHandlers(
  PermissionGuards.marketing.contactLists.read(),
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid(),
      contactListId: z.string().uuid(),
    }),
  ),
  customZValidator(
    "query",
    z.object({
      searchQuery: z.string().optional(),
      sortBy: z.enum(["firstName", "lastName", "email", "phone", "createdAt"]).optional(),
      sortOrder: z.enum(["asc", "desc"]).optional(),
    }),
  ),
  async (c) => {
    const { organizerId, contactListId } = c.req.valid("param");
    const { searchQuery, sortBy, sortOrder } = c.req.valid("query");
    try {
      const contactList = await ContactListsService.getById(contactListId, {
        serialize: true,
        withContacts: true,
        ...(searchQuery !== undefined && { searchQuery }),
        ...(sortBy !== undefined && { sortBy }),
        ...(sortOrder !== undefined && { sortOrder }),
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
        sortBy,
        sortOrder,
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
