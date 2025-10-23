import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "../../../../middlewares";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import logger from "../../../../lib/logger";
import StatusCodes from "../../../../config/status-codes";
import { EventTicketTransactionService } from "../../../../db/services/event-ticket-transaction.service";
import { OrganizerService } from "../../../../db/services/organizer.service";
import { EventService } from "../../../../db/services/event.service";
import { Mailer } from "../../../../lib/mailer";
import {
  generateTicketPurchaseSuccessTemplate,
  generateIndividualTicketQRs,
} from "../../../../constants/mail-templates";
import { format } from "date-fns";
import { getCurrencySignFromCode } from "../../../../lib/helpers";
import { formatInTimeZone } from "date-fns-tz";
import { EventTicketTransactionsQrsService } from "../../../../db/services/event-ticket-transactions-qr.service";

// Helper function to get tickets data with fallback for different transaction structures
function getTicketsFromTransaction(transaction: any) {
  // First try the new tickets array structure
  if (transaction.tickets && Array.isArray(transaction.tickets)) {
    return transaction.tickets;
  }
  // Fallback to cart items structure if available
  if (transaction.cart?.items && Array.isArray(transaction.cart.items)) {
    return transaction.cart.items.map((item: any) => ({
      id: item.ticketId,
      name: item.name,
      quantity: item.quantity,
      cost: item.price,
      price: item.price,
    }));
  }
  return [];
}

export const postOrganizerEventEmailTicketHandler = factory.createHandlers(
  PermissionGuards.events.tickets.email(),
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid(),
      eventId: z.string().uuid(),
    }),
  ),
  customZValidator(
    "json",
    z.object({
      intentId: z.string().uuid(),
      email: z.string().email(),
    }),
  ),
  async (c) => {
    const { organizerId, eventId } = c.req.valid("param");
    try {
      const { intentId, email } = c.req.valid("json");

      const transactionId = await EventTicketTransactionService.getByIntentId(intentId);

      if (!transactionId.id) {
        throw new HTTPException(StatusCodes.HTTP_200_OK, {
          message: "We are still processing your payment. Please try again later.",
        });
      }

      // Get transaction with all related data
      const transaction = await EventTicketTransactionService.getById(transactionId.id, {
        withEvent: true,
        withCart: true,
        withIntent: true,
        serialize: true, // This should give us both tickets array and cart object
      });

      if (
        !transaction ||
        transaction.organizerId !== organizerId ||
        transaction.eventId !== eventId
      ) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          message: "Transaction not found",
        });
      }

      // Get organizer information
      const organizer = await OrganizerService.getById(organizerId, {
        serialize: true,
      });

      if (!organizer) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          message: "Organizer not found",
        });
      }

      // Get event information
      const event = await EventService.getById(transaction.eventId, {
        serialize: true,
      });

      if (!event) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          message: "Event not found",
        });
      }

      // Get QR records for this transaction
      const qrRecords = await EventTicketTransactionsQrsService.getByTransactionId(transaction.id);

      const ticketsData = getTicketsFromTransaction(transaction);

      // Generate email template
      const { html, attachments } = await generateTicketPurchaseSuccessTemplate({
        transactionNumber: transaction.transactionNumber?.toString() ?? "",
        saleReference: transaction.saleReference || "",
        date: transaction.intent?.timezone
          ? formatInTimeZone(transaction.createdAt, transaction.intent?.timezone, "MM/dd/yyyy")
          : format(transaction.createdAt, "MM/dd/yyyy"),
        customerFirstName: transaction.customerFirstName,
        customerLastName: transaction.customerLastName || undefined,
        event: {
          name: event.name || "",
          flyer: event.flyer || "",
          startDate: event?.startDate
            ? formatInTimeZone(event.startDate, event.timezone || "UTC", "MM/dd/yyyy")
            : "",
          endDate: event?.endDate
            ? formatInTimeZone(event.endDate, event.timezone || "UTC", "MM/dd/yyyy")
            : "",
          startTime: event?.startDate
            ? formatInTimeZone(event.startDate, event.timezone || "UTC", "hh:mm a")
            : "",
          endTime: event?.endDate
            ? formatInTimeZone(event.endDate, event.timezone || "UTC", "hh:mm a")
            : "",
          venue: event.venueName || event.venueAddress || "Venue TBD",
        },
        tickets: ticketsData.map((ticket: any) => ({
          id: ticket.id,
          name: ticket.name,
          quantity: ticket.quantity,
          price: (ticket.cost || ticket.price || 0) / 100,
        })),
        totalQty: ticketsData.reduce((sum: number, ticket: any) => sum + ticket.quantity, 0),
        platformFee: `${getCurrencySignFromCode(transaction.currency)}${transaction.platformFee / 100 || 0}`,
        totalPrice: `${getCurrencySignFromCode(transaction.currency)}${transaction.transactionAmount / 100 || 0}`,
        organizer: {
          // phone: organizer.phone || undefined,
          email: organizer.email || undefined,
        },
        qrData: {
          transactionId: transaction.id,
          organizerId: transaction.organizerId,
          eventId: transaction.eventId,
          eventSlug: event.slug,
          customerId: transaction.customerId || "",
          customerEmail: transaction.customerEmail || "",
          customerFirstName: transaction.customerFirstName,
          customerLastName: transaction.customerLastName || undefined,
          tickets: ticketsData.map((ticket: any) => {
            // Try to find QR record by ticketId first, then by cartItemId as fallback
            let qrRecord = qrRecords.find((qr) => qr.ticketId === ticket.id);
            if (!qrRecord && ticket.cartItemId) {
              qrRecord = qrRecords.find((qr) => qr.cartItemId === ticket.cartItemId);
            }

            return {
              id: ticket.id,
              name: ticket.name,
              quantity: ticket.quantity,
              qrId: qrRecord?.id,
              qrIndex: qrRecord?.index,
            };
          }),
          totalTickets: ticketsData.reduce((sum: number, ticket: any) => sum + ticket.quantity, 0),
        },
        individualTicketQRs: generateIndividualTicketQRs({
          transactionId: transaction.id,
          organizerId: transaction.organizerId,
          eventId: transaction.eventId,
          eventSlug: event.slug,
          customerId: transaction.customerId || "",
          customerEmail: transaction.customerEmail || "",
          customerFirstName: transaction.customerFirstName,
          customerLastName: transaction.customerLastName || undefined,
          tickets: ticketsData.map((ticket: any) => {
            // Try to find QR record by ticketId first, then by cartItemId as fallback
            let qrRecord = qrRecords.find((qr) => qr.ticketId === ticket.id);
            if (!qrRecord && ticket.cartItemId) {
              qrRecord = qrRecords.find((qr) => qr.cartItemId === ticket.cartItemId);
            }
            return {
              id: ticket.id,
              name: ticket.name,
              quantity: ticket.quantity,
              qrId: qrRecord?.id,
              qrIndex: qrRecord?.index,
            };
          }),
          totalTickets: ticketsData.reduce((sum: number, ticket: any) => sum + ticket.quantity, 0),
        }),
      });

      // Send email
      const mailer = new Mailer();
      void mailer.sendMail({
        to: email,
        subject: `Your Tickets for ${event.name} - Order #${transaction.transactionNumber?.toString() ?? ""}`,
        html,
        attachments,
        replyTo: organizer.email || undefined,
      });

      logger.info("Ticket email sent successfully", {
        module: "event",
        action: "postOrganizerEventEmailTicketHandler",
        transactionId,
        email,
        organizerId,
      });

      return c.json({
        message: "Ticket email sent successfully",
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error in postOrganizerEventEmailTicketHandler", {
        module: "event",
        action: "postOrganizerEventEmailTicketHandler",
        error: err,
        organizerId,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        message: "Internal server error",
      });
    }
  },
);
