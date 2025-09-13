import { UserRole, TransactionStatus } from "@/db/schema";
import factory from "@/lib/factory";
import { enforceUserRoleMiddleware } from "@/middlewares/enforce-user-role.middleware";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { OrganizerService } from "../../../db/services/organizer.service";
import { EventTicketTransactionService } from "../../../db/services/event-ticket-transaction.service";
import { EventService } from "../../../db/services/event.service";
import { EventTicketService } from "../../../db/services/event-ticket.service";

export const getCalculateStatsHandler = factory.createHandlers(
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

        let totalTicketsSold = 0;
        let totalRevenueAmount = 0;
        let totalSaleAmount = 0;
        let totalRefundAmount = 0;

        // Count tickets sold and calculate revenue from actual transactions
        for (const tx of allTransactions.transactions) {
          // Calculate total tickets sold for this transaction
          let ticketsSold = 0;
          if (tx.tickets && Array.isArray(tx.tickets)) {
            ticketsSold = tx.tickets.reduce((sum, ticket) => sum + ticket.quantity, 0);
          } else {
            // Debug: log transactions without tickets
            logger.warn("Organizer transaction without tickets field", {
              module: "admin",
              action: "getCalculateStatsHandler",
              organizerId: organizer.id,
              transactionId: tx.id,
              hasTickets: !!tx.tickets,
              ticketsType: typeof tx.tickets,
              ticketsValue: tx.tickets,
            });
          }

          totalTicketsSold += ticketsSold;

          // Calculate revenue based on transaction status and refund amounts
          const transactionAmount = tx.transactionAmount || 0;
          const refundAmount = tx.refundAmount || 0;
          const organizerShare = tx.organizerShare || 0;

          // Add to total sale amount (gross sales including refunded)
          totalSaleAmount += transactionAmount;

          // Add to refund amount
          totalRefundAmount += refundAmount;

          // Calculate net revenue (organizer's actual earnings after refunds)
          if (tx.status === TransactionStatus.COMPLETED) {
            // Full transaction revenue
            totalRevenueAmount += organizerShare;
          } else if (tx.status === TransactionStatus.PARTIALLY_REFUNDED) {
            // For partially refunded, add the organizer share and subtract the refund amount
            totalRevenueAmount += organizerShare - refundAmount;
          }
          // For TransactionStatus.REFUNDED, we don't add any revenue (full refund)
        }

        await OrganizerService.updateById(organizer.id, {
          stats: {
            totalTicketsSold,
            totalRevenueAmount: Math.round(totalRevenueAmount),
            totalSaleAmount,
            totalRefundAmount,
          },
        });

        logger.info("Updated organizer stats", {
          module: "admin",
          action: "getCalculateStatsHandler",
          organizerId: organizer.id,
          totalTicketsSold,
          totalRevenueAmount: Math.round(totalRevenueAmount),
          totalSaleAmount,
          totalRefundAmount,
        });
      }

      // Calculate event stats
      const eventsResult = await EventService.getAll({
        liveOnly: false,
        publicOnly: false,
        activeOnly: false,
        serialize: false,
      });

      for (const event of eventsResult.events) {
        // Fetch all transactions for the event (including refunded ones)
        const eventTransactions = await EventTicketTransactionService.getByEventId(event.id);

        // Get event tickets to calculate total capacity
        const eventTickets = await EventTicketService.getByEventId(event.id, { serialize: false });

        // Calculate total tickets amount (capacity) from active, non-deleted event tickets
        let totalTicketsAmount = 0;
        if (eventTickets && Array.isArray(eventTickets)) {
          totalTicketsAmount = eventTickets
            .filter((ticket) => !ticket.deletedAt)
            .reduce((sum, ticket) => {
              return sum + (ticket.quantity || 0);
            }, 0);
        }

        let totalTicketsSold = 0;
        let totalOrganizerEarnings = 0;
        let totalPlatformEarnings = 0;
        let totalRefundAmount = 0;

        // Count tickets sold and calculate revenue from actual transactions
        for (const tx of eventTransactions.transactions) {
          // Calculate total tickets sold for this transaction
          let ticketsSold = 0;
          if (tx.tickets && Array.isArray(tx.tickets)) {
            ticketsSold = tx.tickets.reduce((sum, ticket) => sum + ticket.quantity, 0);
          } else {
            // Debug: log transactions without tickets
            logger.warn("Transaction without tickets field", {
              module: "admin",
              action: "getCalculateStatsHandler",
              eventId: event.id,
              transactionId: tx.id,
              hasTickets: !!tx.tickets,
              ticketsType: typeof tx.tickets,
              ticketsValue: tx.tickets,
            });
          }

          totalTicketsSold += ticketsSold;

          // Calculate revenue based on transaction status and refund amounts
          const transactionAmount = tx.transactionAmount || 0;
          const refundAmount = tx.refundAmount || 0;
          const organizerShare = tx.organizerShare || 0;

          // For now, we'll approximate platform fee as the difference between transaction amount and organizer share
          // This is a simplification since we don't have platformFee in the query results
          // TODO: Consider adding platformFee to the query if more accurate platform revenue is needed
          const platformFee = Math.max(0, transactionAmount - organizerShare);

          // Add to refund amount
          totalRefundAmount += refundAmount;

          // Calculate net revenue based on transaction status
          if (tx.status === TransactionStatus.COMPLETED) {
            // Full transaction revenue
            totalOrganizerEarnings += organizerShare;
            totalPlatformEarnings += platformFee;
          } else if (tx.status === TransactionStatus.PARTIALLY_REFUNDED) {
            // For partially refunded, add organizer share minus their portion of the refund
            // Platform gets the rest of the non-refunded amount
            totalOrganizerEarnings += organizerShare - refundAmount;
            totalPlatformEarnings += platformFee;
          }
          // For TransactionStatus.REFUNDED, we don't add any revenue (full refund)
        }

        await EventService.updateBySlug(event.slug, {
          stats: {
            totalTicketsSold,
            totalOrganizerEarnings: Math.round(totalOrganizerEarnings),
            totalPlatformEarnings: Math.round(totalPlatformEarnings),
            totalRefundAmount,
            totalTicketsAmount,
          },
        });

        logger.info("Updated event stats", {
          module: "admin",
          action: "getCalculateStatsHandler",
          eventId: event.id,
          eventSlug: event.slug,
          totalTicketsSold,
          totalOrganizerEarnings: Math.round(totalOrganizerEarnings),
          totalPlatformEarnings: Math.round(totalPlatformEarnings),
          totalRefundAmount,
          totalTicketsAmount,
        });
      }

      return c.json(
        {
          message:
            "Organizer and event stats calculated successfully (tickets sold, revenue, refunds)",
        },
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
