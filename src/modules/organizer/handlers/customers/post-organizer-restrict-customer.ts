import factory from "@/lib/factory";
import {
  customZValidator,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  getUserMiddleware,
} from "@/middlewares";
import { z } from "zod";
import { enforceSameOrganizer } from "@/middlewares/enforce-same-organizer.middleware";
import { postRestrictOrganizerCustomerSchema } from "@/modules/organizer/organizer.schema";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { OrganizerCustomersService } from "@/db/services/organizer-customers.service";

export const postOrganizerRestrictCustomer = factory.createHandlers(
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
  customZValidator("json", postRestrictOrganizerCustomerSchema),
  async (c) => {
    const { organizerId } = c.req.valid("param");
    const { customerId } = c.req.valid("json");

    try {
      const customer = await OrganizerCustomersService.getByCustomerAndOrganizerId(
        customerId,
        organizerId,
      );

      if (!customer) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: "Customer not found",
          }),
        });
      }

      const existingRestrictedStatus = customer.isRestricted;

      await OrganizerCustomersService.update(customerId, organizerId, {
        isRestricted: !existingRestrictedStatus,
      });

      return c.json({
        message: existingRestrictedStatus
          ? "Customer marked as un-restricted successfully"
          : "Customer marked as restricted successfully",
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error restricting organizer customer", {
        module: "organizer",
        action: "handler:postOrganizerRestrictCustomer",
        error: err,
        organizerId: organizerId,
        customerId: customerId,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
