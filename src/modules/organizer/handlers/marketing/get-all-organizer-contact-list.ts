import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { ContactListsService } from "@/db/services/contact-lists.service";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";

export const getAllOrganizerMarketingList = factory.createHandlers(
  PermissionGuards.marketing.contactLists.read(),
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid(),
    }),
  ),
  customZValidator(
    "query",
    z.object({
      sortBy: z.enum(["firstName", "lastName", "role", "eventsAssigned", "createdAt"]).optional(),
      sortOrder: z.enum(["asc", "desc"]).optional(),
      searchQuery: z.string().optional(),
    }),
  ),
  async (c) => {
    const { organizerId } = c.req.valid("param");
    const { searchQuery, sortBy, sortOrder } = c.req.valid("query");

    try {
      const contactsList = await ContactListsService.getByOrganizerId(organizerId, {
        serialize: true,
        ...(searchQuery !== undefined && { searchQuery }),
        ...(sortBy !== undefined && { sortBy }),
        ...(sortOrder !== undefined && { sortOrder }),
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
        sortBy,
        sortOrder,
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
