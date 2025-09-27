import { OrganizerCustomerType, UserRole } from "@/db/schema";
import { OrganizerCustomersService } from "@/db/services/organizer-customers.service";
import factory from "@/lib/factory";
import { enforceUserRoleMiddleware } from "@/middlewares/enforce-user-role.middleware";
import { EventTicketTransactionService } from "@/db/services/event-ticket-transaction.service";
import { db } from "@/db/connection";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";

export const getSyncOrganizerCustomersHandler = factory.createHandlers(
  enforceUserRoleMiddleware([UserRole.SUPER_ADMIN]),
  async (c) => {
    try {
      await db.transaction(async (tx) => {
        const allCustomers = await OrganizerCustomersService.getAll();

        for (const customer of allCustomers) {
          if (customer.type === OrganizerCustomerType.USER && customer.customerId) {
            // Get the latest transaction of this customer against organizer
            const latestTransaction =
              await EventTicketTransactionService.getLatestByOrganizerAndCustomerId(
                customer.organizerId,
                customer.customerId,
                {
                  tx,
                },
              );

            if (latestTransaction) {
              const ticketsBought = await EventTicketTransactionService.getByOrganizerAndCustomerId(
                customer.organizerId,
                customer.customerId,
                {
                  tx,
                },
              );

              const totalTicketsAmountSpent = ticketsBought.reduce(
                (acc, ticket) => acc + ticket.organizerShare,
                0,
              );

              await OrganizerCustomersService.update(
                customer.customerId,
                customer.organizerId,
                {
                  lastBoughtAt: !customer.lastBoughtAt
                    ? latestTransaction.createdAt
                    : customer.lastBoughtAt,
                  ticketsBought: ticketsBought.length,
                  totalTicketAmountSpent: totalTicketsAmountSpent,
                  firstName: !customer.firstName
                    ? latestTransaction.customer.firstName
                    : customer.firstName,
                  lastName: !customer.lastName
                    ? latestTransaction.customer.lastName
                    : customer.lastName,
                  email: latestTransaction.customer.email,
                },
                {
                  tx,
                },
              );

              logger.info("Organizer customer synced successfully", {
                module: "admin",
                action: "handler:getSyncOrganizerCustomersHandler",
                customerId: customer.customerId,
                organizerId: customer.organizerId,
              });
            }
          }
        }

        return allCustomers;
      });

      return c.json({ message: "Organizer customers synced successfully" });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error syncing organizer customers", {
        module: "admin",
        action: "handler:getSyncOrganizerCustomersHandler",
        error: err,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
