import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { EventTicketTransactionService } from "@/db/services/event-ticket-transaction.service";
import { EventCheckinItemService } from "@/db/services/event-checkin-item.service";
import { db } from "@/db/connection";
import { EventCheckinService } from "@/db/services/event-checkin.service";
import { TicketTransactionCheckinStatus } from "@/db/schema";
import { OrganizerMemberService } from "@/db/services/organizer-members.service";
import { io } from "@/index";
import { eq } from "drizzle-orm";
import { eventCheckinsTable } from "@/db/schema";
import { EventService } from "../../../../db/services/event.service";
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

export const postOrganizerEventUndoCheckinHandler = factory.createHandlers(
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
            .number({ message: "Please enter number of people to undo checkin" })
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
       * 1. Check if the entered quantity can be undone
       *  - Get tickets from the transaction cart
       *  - Match the quantity with checked in items
       * 2. Update or delete records in checkins table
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

      const undoQuantity = tickets.reduce((acc, ticket) => acc + ticket.quantity, 0);

      // Get all QR codes for this transaction to support old QR logic
      const allQrCodesForTransaction = await EventTicketTransactionsQrsService.getByTransactionId(
        transaction.id,
      );
      const checkedInQrCodes = allQrCodesForTransaction.filter((qr) => qr.isCheckedIn);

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

          const checkinItems = await EventCheckinItemService.getByCartItemIdAndTicketId(
            cartTicketItem.id,
            ticket.id,
          );

          const totalCheckedInQuantity = checkinItems.reduce(
            (acc, item) => item.checkinQuantity + acc,
            0,
          );

          if (ticket.quantity > totalCheckedInQuantity) {
            const ticketDetails = await getTicketDetails(tickets);
            throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
              res: c.json({
                message: `Cannot undo checkin for ${ticket.quantity} tickets. Only ${totalCheckedInQuantity} tickets are checked in for this ticket type.`,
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

          if (totalCheckedInQuantity <= 0) {
            const ticketDetails = await getTicketDetails(tickets);
            throw new HTTPException(StatusCodes.HTTP_409_CONFLICT, {
              res: c.json({
                message: `No tickets for ticket ID ${ticket.id} are currently checked in`,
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
        }),
      );

      await db.transaction(async (tx) => {
        // Process each ticket for undo checkin
        for (const ticket of tickets) {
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

          const checkinItems = await EventCheckinItemService.getByCartItemIdAndTicketId(
            cartTicketItem.id,
            ticket.id,
            { tx },
          );

          let remainingQuantityToUndo = ticket.quantity;

          // Process each checkin item for this ticket
          for (const checkinItem of checkinItems) {
            if (remainingQuantityToUndo <= 0) break;

            const quantityToUndoFromThisItem = Math.min(
              remainingQuantityToUndo,
              checkinItem.checkinQuantity,
            );

            if (quantityToUndoFromThisItem === checkinItem.checkinQuantity) {
              // Delete the entire checkin item
              await EventCheckinItemService.deleteById(checkinItem.id, { tx });
            } else {
              // Update the checkin item with reduced quantity
              await EventCheckinItemService.update(
                checkinItem.id,
                {
                  checkinQuantity: checkinItem.checkinQuantity - quantityToUndoFromThisItem,
                },
                { tx },
              );
            }

            remainingQuantityToUndo -= quantityToUndoFromThisItem;
          }
        }

        // Mark all QR codes for this transaction as unchecked in (old QR support)
        if (checkedInQrCodes.length > 0) {
          await Promise.all(
            checkedInQrCodes.map((qr) =>
              EventTicketTransactionsQrsService.update(
                qr.id,
                {
                  isCheckedIn: false,
                  checkedInBy: null,
                },
                {
                  tx,
                },
              ),
            ),
          );
        }

        // Update checkin records
        const checkins = await EventCheckinService.getByTransactionId(transactionId, { tx });

        for (const checkin of checkins) {
          // Get all checkin items for this checkin record
          const checkinItems = await EventCheckinItemService.getByCheckinId(checkin.id, { tx });
          const totalCheckinQuantity = checkinItems.reduce(
            (acc, item) => acc + item.checkinQuantity,
            0,
          );

          if (totalCheckinQuantity === 0) {
            // Delete all checkin items first, then delete the checkin record
            for (const checkinItem of checkinItems) {
              await EventCheckinItemService.deleteById(checkinItem.id, { tx });
            }
            // Now delete the checkin record
            await tx.delete(eventCheckinsTable).where(eq(eventCheckinsTable.id, checkin.id));
          } else {
            // Update the checkin record with new quantity
            await EventCheckinService.update(
              checkin.id,
              { checkinQuantity: totalCheckinQuantity },
              { tx },
            );
          }
        }

        // Calculate new total checked-in quantity
        const allCheckinItems = await Promise.all(
          (transaction.cart?.items || []).map(async (cartItem) => {
            return await EventCheckinItemService.getByCartItemId(cartItem.id, { tx });
          }),
        );

        const newTotalCheckinQuantity = allCheckinItems
          .flat()
          .reduce((acc, item) => acc + item.checkinQuantity, 0);

        // Calculate total purchased quantity across all cart items
        const totalPurchasedQuantity =
          transaction.cart?.items.reduce((acc, item) => acc + item.quantity, 0) || 0;

        // Determine checkin status - for old QR support, check if all QR codes are checked in
        let checkinStatus: TicketTransactionCheckinStatus;
        if (allQrCodesForTransaction.length > 0) {
          // If there are QR codes, check if all are checked in
          const allQrCodesCheckedIn = allQrCodesForTransaction.every((qr) => qr.isCheckedIn);
          checkinStatus = allQrCodesCheckedIn
            ? TicketTransactionCheckinStatus.COMPLETE
            : newTotalCheckinQuantity === 0
              ? TicketTransactionCheckinStatus.PENDING
              : TicketTransactionCheckinStatus.PARTIAL;
        } else {
          // Fallback to quantity-based logic for transactions without QR codes
          if (newTotalCheckinQuantity === 0) {
            checkinStatus = TicketTransactionCheckinStatus.PENDING;
          } else if (newTotalCheckinQuantity >= totalPurchasedQuantity) {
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

        // Update event checkin stats using atomic decrement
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

        // Use atomic decrement to prevent race conditions and ensure non-negative values
        await EventService.decrementStat(event.id, "totalCheckedIn", undoQuantity, {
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
            quantity: undoQuantity,
            tickets,
            action: "undone",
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
              quantity: undoQuantity,
              tickets,
              action: "undone",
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
          logger.error("Failed to emit checkin updated event via socket", {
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
        message: "Successfully undone checkin for users",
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

      logger.error("Error undoing checkin for customer", {
        module: "organizer",
        action: "handler:postOrganizerEventUndoCheckin",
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
