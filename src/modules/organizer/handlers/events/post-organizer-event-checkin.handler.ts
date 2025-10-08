import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { EventTicketTransactionService } from "@/db/services/event-ticket-transaction.service";
import { EventCheckinItemService } from "@/db/services/event-checkin-item.service";
import { db } from "@/db/connection";
import { EventCheckinService } from "@/db/services/event-checkin.service";
import { type NewEventCheckinsItem, TicketTransactionCheckinStatus } from "@/db/schema";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";
import { OrganizerMemberService } from "@/db/services/organizer-members.service";
import { io } from "@/index";
import { EventService } from "@/db/services/event.service";
import { EventTicketService } from "@/db/services/event-ticket.service";
import { EventTicketTransactionsQrsService } from "@/db/services/event-ticket-transactions-qr.service";

// Helper function to get ticket details
async function getTicketDetails(tickets: Array<{ id: string; quantity: number }>) {
  return await Promise.all(
    tickets.map(async (ticket) => {
      const ticketInfo = await EventTicketService.getById(ticket.id);
      return {
        id: ticket.id,
        name: ticketInfo?.name || "Unknown Ticket",
        quantity: ticket.quantity,
      };
    }),
  );
}

/**
 * Use postOrganizerEventQRCheckinHandler instead
 *
 * @deprecated
 */
export const postOrganizerEventCheckinHandler = factory.createHandlers(
  PermissionGuards.events.checkin(),
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid(),
    }),
  ),
  customZValidator(
    "json",
    z.object({
      transactionId: z
        .string({ message: "Please enter transaction id" })
        .uuid("Please enter a valid transaction id"),
      tickets: z
        .object({
          id: z
            .string({ message: "Please enter a ticket id" })
            .uuid("Please enter a valid ticket id"),
          quantity: z
            .number({ message: "Please enter number of people checked in" })
            .int("Quantity must be a whole number")
            .min(1, "Quantity must be at least 1"),
        })
        .array()
        .min(1, "Please select at least one ticket"),
    }),
  ),
  async (c) => {
    const { transactionId, tickets } = c.req.valid("json");
    const { organizerId } = c.req.valid("param");

    try {
      /**
       * 1. Check if the entered quantity is available for checkin
       *  - Get tickets from the transaction cart
       *  - Match the quantity with checked in items
       * 2. Create a record in checkins table
       * 3. Update checkin status in transaction
       */
      const transaction = await EventTicketTransactionService.getById(transactionId, {
        serialize: true,
      });

      if (!transaction) {
        const ticketDetails = await getTicketDetails(tickets);
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: "Transaction not found",
            payload: {
              tickets: ticketDetails,
            },
          }),
        });
      }

      // If the transaction is refunded, throw an error
      if (!transaction.isCheckinAllowed) {
        const ticketDetails = await getTicketDetails(tickets);
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Checkin not allowed",
            payload: {
              firstName: transaction.customerFirstName,
              lastName: transaction.customerLastName,
              email: transaction.customerEmail,
              tickets: ticketDetails,
            },
          }),
        });
      }

      const checkinItems: Omit<NewEventCheckinsItem, "checkinId">[] = [];

      await Promise.all(
        tickets.map(async (ticket) => {
          const cartTicketItem = transaction.cart?.items.find(
            (item) => ticket.id === item.ticketId,
          );
          if (!cartTicketItem) {
            const ticketDetails = await getTicketDetails(tickets);
            throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
              res: c.json({
                message: `Ticket with ID ${ticket.id} was not purchased in this transaction`,
                payload: {
                  firstName: transaction.customerFirstName,
                  lastName: transaction.customerLastName,
                  email: transaction.customerEmail,
                  tickets: ticketDetails,
                },
              }),
            });
          }

          const alreadyCheckinTickets = await EventCheckinItemService.getByCartItemId(
            cartTicketItem.id,
          );

          const alreadyCheckinTicketsQuantity = alreadyCheckinTickets.reduce(
            (acc, item) => item.checkinQuantity + acc,
            0,
          );

          const availableQuantity = cartTicketItem.quantity - alreadyCheckinTicketsQuantity;

          if (ticket.quantity > availableQuantity) {
            const ticketDetails = await getTicketDetails(tickets);

            if (availableQuantity <= 0) {
              throw new HTTPException(StatusCodes.HTTP_409_CONFLICT, {
                res: c.json({
                  message: `All tickets for this event have been checked-in`,
                  payload: {
                    firstName: transaction.customerFirstName,
                    lastName: transaction.customerLastName,
                    email: transaction.customerEmail,
                    tickets: ticketDetails,
                    organizerShare: transaction.organizerShare,
                    paymentMethod: transaction.paymentMethod,
                  },
                }),
              });
            }

            throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
              res: c.json({
                message: `Cannot check in ${ticket.quantity} tickets. Only ${availableQuantity} tickets are available for checkin.`,
                payload: {
                  firstName: transaction.customerFirstName,
                  lastName: transaction.customerLastName,
                  email: transaction.customerEmail,
                  tickets: ticketDetails,
                  organizerShare: transaction.organizerShare,
                  paymentMethod: transaction.paymentMethod,
                },
              }),
            });
          }

          if (availableQuantity <= 0) {
            const ticketDetails = await getTicketDetails(tickets);
            throw new HTTPException(StatusCodes.HTTP_409_CONFLICT, {
              res: c.json({
                message: `Already checked-in`,
                payload: {
                  firstName: transaction.customerFirstName,
                  lastName: transaction.customerLastName,
                  email: transaction.customerEmail,
                  tickets: ticketDetails,
                  organizerShare: transaction.organizerShare,
                  paymentMethod: transaction.paymentMethod,
                },
              }),
            });
          }

          checkinItems.push({
            cartItemId: cartTicketItem.id,
            checkinQuantity: ticket.quantity,
            ticketId: ticket.id,
          });
        }),
      );

      const checkinQuantity = tickets.reduce((acc, ticket) => acc + ticket.quantity, 0);

      // Get all QR codes for this transaction to support old QR logic
      const allQrCodesForTransaction = await EventTicketTransactionsQrsService.getByTransactionId(
        transaction.id,
      );
      const uncheckedQrCodes = allQrCodesForTransaction.filter((qr) => !qr.isCheckedIn);

      await db.transaction(async (tx) => {
        const checkin = await EventCheckinService.create(
          {
            eventId: transaction.eventId,
            transactionId: transaction.id,
            customerId: transaction.customerId,
            checkedInBy: c.var.user.id,
            checkinQuantity: checkinQuantity,
          },
          {
            tx,
          },
        );

        const transformedCheckinItems = checkinItems.map((item) => ({
          ...item,
          checkinId: checkin.id,
        }));

        await EventCheckinItemService.create(transformedCheckinItems, { tx });

        // Mark all QR codes for this transaction as checked in (old QR support)
        if (uncheckedQrCodes.length > 0) {
          await Promise.all(
            uncheckedQrCodes.map((qr) =>
              EventTicketTransactionsQrsService.update(
                qr.id,
                {
                  isCheckedIn: true,
                  checkedInBy: c.var.user.id,
                },
                {
                  tx,
                },
              ),
            ),
          );
        }

        // Calculate total purchased quantity across all cart items
        const totalPurchasedQuantity =
          transaction.cart?.items.reduce((acc, item) => acc + item.quantity, 0) || 0;

        // Calculate total checked-in quantity (existing + current checkin)
        const newTotalCheckinQuantity = transaction.checkinQuantity + checkinQuantity;

        // Determine checkin status - for old QR support, check if all QR codes are checked in
        let checkinStatus: TicketTransactionCheckinStatus;
        if (allQrCodesForTransaction.length > 0) {
          // If there are QR codes, check if all are checked in
          const allQrCodesCheckedIn = allQrCodesForTransaction.every((qr) => qr.isCheckedIn);
          checkinStatus = allQrCodesCheckedIn
            ? TicketTransactionCheckinStatus.COMPLETE
            : TicketTransactionCheckinStatus.PARTIAL;
        } else {
          // Fallback to quantity-based logic for transactions without QR codes
          if (newTotalCheckinQuantity >= totalPurchasedQuantity) {
            checkinStatus = TicketTransactionCheckinStatus.COMPLETE;
          } else {
            checkinStatus = TicketTransactionCheckinStatus.PARTIAL;
          }
        }

        await EventTicketTransactionService.update(
          transaction.id,
          {
            checkinStatus: checkinStatus,
            checkinQuantity: newTotalCheckinQuantity,
          },
          {
            tx,
          },
        );

        // Update event checkin stats using atomic increment
        const event = await EventService.getById(transaction.eventId);

        if (!event) {
          const ticketDetails = await getTicketDetails(tickets);
          throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
            res: c.json({
              message: "Event not found",
              payload: {
                firstName: transaction.customerFirstName,
                lastName: transaction.customerLastName,
                email: transaction.customerEmail,
                tickets: ticketDetails,
              },
            }),
          });
        }

        // Use atomic increment to prevent race conditions
        await EventService.incrementStat(event.id, "totalCheckedIn", checkinQuantity, {
          tx,
        });

        // Get updated event stats for socket emission
        const updatedEvent = await EventService.getById(transaction.eventId, { tx });
        const totalCheckedIn = updatedEvent?.stats?.totalCheckedIn || 0;
        const totalTicketsSold = updatedEvent?.stats?.totalTicketsSold || 0;
        const totalPending = totalTicketsSold - totalCheckedIn;

        // Emit socket event to organizer and all team members
        try {
          const teamUserIds = await OrganizerMemberService.getUserIdsByOrganizerId(organizerId);

          io.to(`organizer:${organizerId}`).emit("checkin:updated", {
            organizerId,
            eventId: transaction.eventId,
            transactionId: transaction.id,
            actionBy: c.var.user.id,
            quantity: checkinQuantity,
            tickets,
            action: "checked_in",
            totalCheckedIn,
            totalTicketsSold,
            totalPending,
          });

          logger.info("Emitting checkin updated event to organizer", {
            module: "sockets",
            action: "emit:checkin:updated",
            organizerId,
            eventId: transaction.eventId,
            transactionId: transaction.id,
          });

          for (const userId of teamUserIds) {
            io.to(`user:${userId}`).emit("checkin:updated", {
              organizerId,
              eventId: transaction.eventId,
              transactionId: transaction.id,
              actionBy: c.var.user.id,
              quantity: checkinQuantity,
              tickets,
              action: "checked_in",
              totalCheckedIn,
              totalTicketsSold,
              totalPending,
            });

            logger.info("Emitting checkin updated event to team member", {
              module: "sockets",
              action: "emit:checkin:updated",
              organizerId,
              eventId: transaction.eventId,
              transactionId: transaction.id,
            });
          }
        } catch (emitErr) {
          logger.error("Failed to emit checkin event via socket", {
            module: "sockets",
            action: "emit:checkin:updated",
            error: emitErr,
            organizerId,
          });
        }
      });

      // Get ticket details for the response
      const ticketDetails = await getTicketDetails(tickets);

      return c.json({
        message: "Successfully checked in users",
        payload: {
          firstName: transaction.customerFirstName,
          lastName: transaction.customerLastName,
          email: transaction.customerEmail,
          tickets: ticketDetails,
          organizerShare: transaction.organizerShare,
          paymentMethod: transaction.paymentMethod,
        },
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error checking in customer", {
        module: "organizer",
        action: "handler:postOrganizerEventCheckin",
        error: err,
        organizerId: organizerId,
        transactionId: transactionId,
        tickets: tickets,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
