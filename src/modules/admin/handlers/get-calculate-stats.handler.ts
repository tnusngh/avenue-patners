import { UserRole } from "@/db/schema";
import factory from "@/lib/factory";
import { enforceUserRoleMiddleware } from "@/middlewares/enforce-user-role.middleware";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { OrganizerService } from "../../../db/services/organizer.service";
import { EventTicketTransactionService } from "../../../db/services/event-ticket-transaction.service";
import { EventService } from "../../../db/services/event.service";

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

        // Count tickets sold from actual transactions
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

        let totalTicketsSold = 0;

        // Count tickets sold from actual transactions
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
        }

        await EventService.updateBySlug(event.slug, {
          stats: {
            totalTicketsSold,
          },
        });

        logger.info("Updated event tickets sold count", {
          module: "admin",
          action: "getCalculateStatsHandler",
          eventId: event.id,
          eventSlug: event.slug,
          totalTicketsSold,
        });
      }

      return c.json(
        { message: "Organizer and event tickets sold calculated successfully" },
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
