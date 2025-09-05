import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { z } from "zod";
import { EventTicketCartService } from "@/db/services/event-ticket-cart.service";
import { EventTicketTransactionService } from "@/db/services/event-ticket-transaction.service";
import { EventService } from "@/db/services/event.service";

export const getOrganizerAbandonedCartCustomersHandler = factory.createHandlers(
  PermissionGuards.customers.read(),
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid(),
      eventId: z.string().uuid(),
    }),
  ),
  customZValidator(
    "query",
    z.object({
      type: z.enum(["customers", "abandoned_carts"]),
      page: z.string().transform(Number).pipe(z.number().min(1)).optional().default("1"),
      limit: z.string().transform(Number).pipe(z.number().min(1).max(100)).optional().default("10"),
    }),
  ),
  async (c) => {
    try {
      const { organizerId, eventId } = c.req.valid("param");
      const { type, page, limit } = c.req.valid("query");

      logger.info("Handler called", {
        module: "organizer",
        action: "getOrganizerAbandonedCartCustomersHandler",
        organizerId,
        eventId,
        type,
        page,
        limit,
      });

      // Verify the event belongs to the organizer
      const event = await EventService.getById(eventId);
      if (!event || event.organizerId !== organizerId) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: "Event not found or does not belong to this organizer",
          }),
        });
      }

      if (type === "abandoned_carts") {
        logger.info("Getting abandoned carts for event", {
          module: "organizer",
          action: "getOrganizerAbandonedCartCustomersHandler",
          organizerId,
          eventId,
          type,
        });

        const abandonedCarts = await EventTicketCartService.getAbandonedCartsByEventId(eventId);

        logger.info("Retrieved abandoned carts", {
          module: "organizer",
          action: "getOrganizerAbandonedCartCustomersHandler",
          eventId,
          abandonedCartsCount: abandonedCarts.length,
          abandonedCarts: abandonedCarts.map((cart) => ({
            id: cart.id,
            customerId: cart.customerId,
            hasCustomer: !!cart.customer,
          })),
        });

        // Apply pagination
        const startIndex = (page - 1) * limit;
        const endIndex = startIndex + limit;
        const paginatedCarts = abandonedCarts.slice(startIndex, endIndex);

        return c.json({
          message: "Abandoned cart customers retrieved successfully",
          payload: {
            customers: paginatedCarts.map((cart) => ({
              cartId: cart.id,
              customerId: cart.customerId,
              eventId: cart.eventId,
              totalAmount: cart.totalAmount,
              currency: cart.currency,
              createdAt: cart.createdAt,
              updatedAt: cart.updatedAt,
              customer: cart.customer
                ? {
                    id: cart.customer.id,
                    email: cart.customer.email,
                    phoneNumber: cart.customer.phoneNumber,
                    firstName: cart.customer.firstName,
                    lastName: cart.customer.lastName,
                  }
                : null,
            })),
            pagination: {
              page,
              limit,
              totalPages: Math.ceil(abandonedCarts.length / limit),
              totalItems: abandonedCarts.length,
            },
          },
        });
      }

      // For "customers" type, get regular customers (completed transactions)
      logger.info("Getting regular customers for event", {
        module: "organizer",
        action: "getOrganizerAbandonedCartCustomersHandler",
        organizerId,
        eventId,
        type,
      });

      const { transactions } = await EventTicketTransactionService.getByEventId(eventId, {
        transactionStatusFilter: "completed_only",
        withUsers: true,
      });

      // Return only unique customers by id
      const seen = new Set<string>();
      const customers = transactions
        .map((tx: any) => tx.customer)
        .filter((customer: any) => {
          if (!customer || !customer.id) return false;
          if (seen.has(customer.id)) return false;
          seen.add(customer.id);
          return true;
        });

      // Apply pagination
      const startIndex = (page - 1) * limit;
      const endIndex = startIndex + limit;
      const paginatedCustomers = customers.slice(startIndex, endIndex);

      logger.info("Retrieved regular customers", {
        module: "organizer",
        action: "getOrganizerAbandonedCartCustomersHandler",
        eventId,
        totalCustomersCount: customers.length,
        paginatedCount: paginatedCustomers.length,
      });

      return c.json({
        message: "Regular customers retrieved successfully",
        payload: {
          customers: paginatedCustomers.map((customer: any) => ({
            customerId: customer.id,
            eventId: eventId,
            createdAt: customer.createdAt,
            updatedAt: customer.updatedAt,
            customer: {
              id: customer.id,
              email: customer.email,
              phoneNumber: customer.phoneNumber,
              firstName: customer.firstName,
              lastName: customer.lastName,
            },
          })),
          pagination: {
            page,
            limit,
            totalPages: Math.ceil(customers.length / limit),
            totalItems: customers.length,
          },
        },
      });
    } catch (err: any) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error getting abandoned cart customers", {
        action: "handler:getOrganizerAbandonedCartCustomersHandler",
        module: "organizer",
        organizerId: c.req.valid("param").organizerId,
        error: err,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
