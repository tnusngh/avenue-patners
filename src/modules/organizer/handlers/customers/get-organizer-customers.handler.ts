import factory from "@/lib/factory";
import {
  customZValidator,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  getUserMiddleware,
} from "@/middlewares";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { enforceSameOrganizer } from "@/middlewares/enforce-same-organizer.middleware";
import { OrganizerCustomersService } from "@/db/services/organizer-customers.service";

export const getOrganizerCustomersHandler = factory.createHandlers(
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
  customZValidator(
    "query",
    z.object({
      page: z
        .string()
        .transform((val) => parseInt(val))
        .optional(),
      limit: z
        .string()
        .transform((val) => parseInt(val))
        .optional(),
      searchQuery: z.string().optional(),
    }),
  ),
  async (c) => {
    const { organizerId } = c.req.valid("param");
    const { page = 1, limit = 10, searchQuery } = c.req.valid("query");
    try {
      const result = await OrganizerCustomersService.getByOrganizerId(organizerId, {
        serialize: true,
        page,
        limit,
        searchQuery,
      });

      return c.json({
        message: "Organizer customers fetched successfully",
        payload: {
          customers: result.customers,
          meta: {
            pagination: result.pagination,
          },
        },
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error getting organizer customers:", {
        module: "organizer",
        action: "handler:getOrganizerCustomers",
        error: err,
        organizerId: organizerId,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
