import { UserRole, TransactionStatus } from "@/db/schema";
import factory from "@/lib/factory";
import { enforceUserRoleMiddleware } from "@/middlewares/enforce-user-role.middleware";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { OrganizerService } from "../../../db/services/organizer.service";
import { EventTicketTransactionService } from "../../../db/services/event-ticket-transaction.service";

export const getCalculateOrganizerTicketsSoldHandler = factory.createHandlers(
  enforceUserRoleMiddleware([UserRole.SUPER_ADMIN]),
  async (c) => {
    try {
      const organizers = await OrganizerService.getAll();

      for (const organizer of organizers) {
        // Fetch all transactions for the organizer (no date filters)
        const allTransactions = await EventTicketTransactionService.getByOrganizerId(
          organizer.id,
          {},
        );

        // Only include completed or partially_refunded transactions
        const filtered = allTransactions.transactions.filter(
          (tx) =>
            tx.status === TransactionStatus.COMPLETED ||
            tx.status === TransactionStatus.PARTIALLY_REFUNDED,
        );

        let totalTicketsSold = 0;

        // Count tickets sold from actual transactions
        for (const tx of filtered) {
          // Calculate total tickets sold for this transaction
          let ticketsSold = 0;
          if (tx.tickets && Array.isArray(tx.tickets)) {
            ticketsSold = tx.tickets.reduce((sum, ticket) => sum + ticket.quantity, 0);
          }

          // For partially refunded transactions, subtract refunded tickets
          if (tx.status === TransactionStatus.PARTIALLY_REFUNDED && tx.refundAmount) {
            // Estimate refunded tickets based on refund amount vs transaction amount
            const refundRatio = tx.refundAmount / tx.transactionAmount;
            ticketsSold = Math.floor(ticketsSold * (1 - refundRatio));
          }

          totalTicketsSold += ticketsSold;
        }

        await OrganizerService.updateById(organizer.id, {
          stats: {
            totalTicketsSold,
          },
        });

        logger.info("Updated organizer tickets sold count", {
          module: "admin",
          action: "getCalculateOrganizerTicketsSoldHandler",
          organizerId: organizer.id,
          totalTicketsSold,
        });
      }

      return c.json(
        { message: "Organizer tickets sold calculated successfully" },
        StatusCodes.HTTP_200_OK,
      );
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error calculating organizer tickets sold", {
        module: "admin",
        action: "getCalculateOrganizerTicketsSoldHandler",
        error: err,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
