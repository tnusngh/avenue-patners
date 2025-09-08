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
        const abandonedCarts = await EventTicketCartService.getAbandonedCartsByEventId(eventId);

        // Apply unique customer deduplication logic (same as marketing module)
        const uniqueEmails = new Set<string>();
        const uniquePhones = new Set<string>();
        const uniqueCustomers = new Map<string, any>();

        for (const cart of abandonedCarts) {
          if (cart.customer) {
            const email = cart.customer.email ? cart.customer.email.toLowerCase().trim() : null;
            const phone = cart.customer.phoneNumber ? cart.customer.phoneNumber.trim() : null;

            // Create unique key for deduplication - prefer email, fallback to phone, then name
            const uniqueKey =
              email || phone || `${cart.customer.firstName}-${cart.customer.lastName}`;

            if (!uniqueCustomers.has(uniqueKey)) {
              // Only add if we haven't seen this email/phone before
              if (
                (email && !uniqueEmails.has(email)) ||
                (phone && !uniquePhones.has(phone)) ||
                (!email && !phone)
              ) {
                if (email) uniqueEmails.add(email);
                if (phone) uniquePhones.add(phone);

                uniqueCustomers.set(uniqueKey, {
                  cartId: cart.id,
                  customerId: cart.customerId,
                  eventId: cart.eventId,
                  totalAmount: cart.totalAmount,
                  currency: cart.currency,
                  createdAt: cart.createdAt,
                  updatedAt: cart.updatedAt,
                  customer: {
                    id: cart.customer.id,
                    email: cart.customer.email,
                    phoneNumber: cart.customer.phoneNumber,
                    firstName: cart.customer.firstName,
                    lastName: cart.customer.lastName,
                  },
                });
              }
            }
          }
        }

        const uniqueCustomersArray = Array.from(uniqueCustomers.values());

        // Apply pagination
        const startIndex = (page - 1) * limit;
        const endIndex = startIndex + limit;
        const paginatedCarts = uniqueCustomersArray.slice(startIndex, endIndex);

        return c.json({
          message: "Abandoned cart customers retrieved successfully",
          payload: {
            customers: paginatedCarts,
            pagination: {
              page,
              limit,
              totalPages: Math.ceil(uniqueCustomersArray.length / limit),
              totalItems: uniqueCustomersArray.length,
            },
          },
        });
      }

      const { transactions } = await EventTicketTransactionService.getByEventId(eventId, {
        transactionStatusFilter: "completed_only",
        withUsers: true,
      });

      // Apply unique customer deduplication logic (same as marketing module)
      const uniqueEmails = new Set<string>();
      const uniquePhones = new Set<string>();
      const uniqueCustomers = new Map<string, any>();

      for (const tx of transactions) {
        if (tx.customer) {
          const email = tx.customer.email ? tx.customer.email.toLowerCase().trim() : null;
          const phone = tx.customer.phoneNumber ? tx.customer.phoneNumber.trim() : null;

          // Create unique key for deduplication - prefer email, fallback to phone, then name
          const uniqueKey = email || phone || `${tx.customer.firstName}-${tx.customer.lastName}`;

          if (!uniqueCustomers.has(uniqueKey)) {
            // Only add if we haven't seen this email/phone before
            if (
              (email && !uniqueEmails.has(email)) ||
              (phone && !uniquePhones.has(phone)) ||
              (!email && !phone)
            ) {
              if (email) uniqueEmails.add(email);
              if (phone) uniquePhones.add(phone);

              uniqueCustomers.set(uniqueKey, {
                customerId: tx.customer.id,
                eventId: eventId,
                createdAt: tx.customer.createdAt,
                updatedAt: tx.customer.updatedAt,
                customer: {
                  id: tx.customer.id,
                  email: tx.customer.email,
                  phoneNumber: tx.customer.phoneNumber,
                  firstName: tx.customer.firstName,
                  lastName: tx.customer.lastName,
                },
              });
            }
          }
        }
      }

      const uniqueCustomersArray = Array.from(uniqueCustomers.values());

      // Apply pagination
      const startIndex = (page - 1) * limit;
      const endIndex = startIndex + limit;
      const paginatedCustomers = uniqueCustomersArray.slice(startIndex, endIndex);

      return c.json({
        message: "Regular customers retrieved successfully",
        payload: {
          customers: paginatedCustomers,
          pagination: {
            page,
            limit,
            totalPages: Math.ceil(uniqueCustomersArray.length / limit),
            totalItems: uniqueCustomersArray.length,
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
