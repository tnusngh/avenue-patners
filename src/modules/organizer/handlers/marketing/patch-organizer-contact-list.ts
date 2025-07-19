import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { ContactListsService } from "@/db/services/contact-lists.service";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";

export const patchOrganizerContactListHandler = factory.createHandlers(
  PermissionGuards.marketing.contactLists.update(),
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
      title: z.string().min(1, "Title is required").optional(),
      description: z.string().optional(),
    }),
  ),
  async (c) => {
    const { organizerId, contactListId } = c.req.valid("param");
    const { title, description } = c.req.valid("json");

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

      await ContactListsService.update(contactListId, {
        title,
        description,
      });

      return c.json(
        {
          message: "Contact list updated successfully",
        },
        {
          status: StatusCodes.HTTP_200_OK,
        },
      );
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error updating contact list", {
        error: err,
        module: "marketing",
        action: "handler:patchOrganizerContactList",
        organizerId,
        contactListId,
        payload: {
          title,
          description,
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
