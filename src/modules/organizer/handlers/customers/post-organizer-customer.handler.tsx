import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { z } from "zod";
import { OrganizerCustomersService } from "@/db/services/organizer-customers.service";
import { OrganizerCustomerType } from "@/db/schema";
import { UserService } from "@/db/services/user.service";
import { db } from "@/db/connection";

export const postOrganizerCustomerHandler = factory.createHandlers(
  PermissionGuards.customers.create(),
  customZValidator(
    "json",
    z.object({
      firstName: z.string().optional(),
      lastName: z.string().optional(),
      email: z.string().email().optional(),
      phone: z.string().optional(),
      organizerId: z
        .string({ required_error: "Organizer ID is required" })
        .uuid("Please enter a valid organizer id"),
    }),
  ),
  async (c) => {
    try {
      const { firstName, lastName, email, phone, organizerId } = c.req.valid("json");
      let existingUserId: string | null = null;

      await db.transaction(async (tx) => {
        // check if customer with same phone number already exists
        if (phone) {
          const existingCustomer = await OrganizerCustomersService.getByPhoneAndOrganizerId(
            phone,
            organizerId,
          );

          if (existingCustomer) {
            throw new HTTPException(StatusCodes.HTTP_409_CONFLICT, {
              res: c.json({
                message: "Customer with same phone number already exists",
              }),
            });
          }

          const user = await UserService.getByPhoneNumber(phone);

          if (user) {
            existingUserId = user.id;
          }

          if (!existingUserId) {
            const [user] = await UserService.create(phone, {}, { tx });
            existingUserId = user.id;
          }
        }

        await OrganizerCustomersService.create(
          {
            firstName,
            lastName,
            email,
            phone,
            organizerId,
            ticketsBought: 0,
            type: existingUserId ? OrganizerCustomerType.USER : OrganizerCustomerType.IMPORTED,
            customerId: existingUserId ?? null,
          },
          {
            tx,
          },
        );
      });

      return c.json({
        message: "Customer created successfully",
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error creating customer", {
        module: "organizer",
        action: "handler:postOrganizerCustomerHandler",
        error: err,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
