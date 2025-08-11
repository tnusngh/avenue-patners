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
import { generateTicketPurchaseSuccessTemplate } from "../../../../constants/mail-templates";
import { format } from "date-fns";
import { getCurrencySignFromCode } from "../../../../lib/helpers";

export const postOrganizerEventEmailTicketHandler = factory.createHandlers(
  PermissionGuards.events.read(),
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
        serialize: true,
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

      // Prepare email data
      const emailData = {
        orderId: transaction.saleReference,
        date: format(transaction.createdAt, "dd/MM/yyyy"),
        customerFirstName: transaction.customerFirstName,
        customerLastName: transaction.customerLastName || undefined,
        event: {
          name: event.name,
          flyer: event.flyer || "",
          startDate: format(event.startDate, "dd/MM/yyyy"),
          endDate: format(event.endDate, "dd/MM/yyyy"),
          startTime: format(event.startDate, "hh:mm a"),
          endTime: format(event.endDate, "hh:mm a"),
          venue: event.venueName || event.venueAddress || "Venue TBD",
        },
        tickets:
          (transaction as any).tickets?.map((ticket: any) => ({
            id: ticket.id,
            name: ticket.name,
            quantity: ticket.quantity,
            price: ticket.cost,
          })) || [],
        totalQty:
          (transaction as any).tickets?.reduce(
            (sum: number, ticket: any) => sum + ticket.quantity,
            0,
          ) || 0,
        platformFee: `${getCurrencySignFromCode(transaction.currency)}${(transaction as any).platformFee || 0}`,
        totalPrice: `${getCurrencySignFromCode(transaction.currency)}${transaction.transactionAmount / 100}`,
        organizer: {
          phone: organizer.phone || undefined,
          email: organizer.email || undefined,
        },
        qrData: {
          id: transaction.id,
          organizerId: transaction.organizerId,
          eventId: transaction.eventId,
          eventSlug: event.slug,
          customerId: transaction.customerId || "",
          customerEmail: transaction.customerEmail || "",
          customerFirstName: transaction.customerFirstName,
          customerLastName: transaction.customerLastName || undefined,
          tickets:
            (transaction as any).tickets?.map((ticket: any) => ({
              id: ticket.id,
              name: ticket.name,
              quantity: ticket.quantity,
            })) || [],
          totalTickets:
            (transaction as any).tickets?.reduce(
              (sum: number, ticket: any) => sum + ticket.quantity,
              0,
            ) || 0,
        },
      };

      // Generate email template
      const { html, attachments } = await generateTicketPurchaseSuccessTemplate({
        ...emailData,
        qrData: {
          transactionId: transaction.id,
          organizerId: transaction.organizerId,
          eventId: transaction.eventId,
          eventSlug: event.slug,
          customerId: transaction.customerId || "",
          customerEmail: transaction.customerEmail || "",
          customerFirstName: transaction.customerFirstName,
          customerLastName: transaction.customerLastName || undefined,
          tickets:
            (transaction as any).tickets?.map((ticket: any) => ({
              id: ticket.id,
              name: ticket.name,
              quantity: ticket.quantity,
            })) || [],
          totalTickets:
            (transaction as any).tickets?.reduce(
              (sum: number, ticket: any) => sum + ticket.quantity,
              0,
            ) || 0,
        },
      });

      // Send email
      const mailer = new Mailer();
      mailer.sendMail({
        to: email,
        subject: `Your Tickets for ${event.name} - Order #${transaction.saleReference}`,
        html,
        attachments,
        replyTo: organizer.email || undefined,
      });

      if (organizer.email) {
        mailer.sendMail({
          to: organizer.email,
          subject: `[Partner Copy] Your Tickets for ${event.name} - Order #${transaction.saleReference}`,
          html,
          attachments,
          replyTo: organizer.email || undefined,
        });
      }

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
