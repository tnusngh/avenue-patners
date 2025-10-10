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
import { TicketTransactionCheckinStatus } from "@/db/schema";
import {
  createEventIdExtractor,
  PermissionGuards,
} from "@/middlewares/enforce-permission.middleware";
import { OrganizerMemberService } from "@/db/services/organizer-members.service";
import { io } from "@/index";
import { EventService } from "@/db/services/event.service";
import { EventTicketTransactionsQrsService } from "@/db/services/event-ticket-transactions-qr.service";
import { eq } from "drizzle-orm";
import { eventCheckinsTable } from "@/db/schema";

// Helper function to get ticket details for multiple QR codes
function getTicketDetails(
  qrDetails: Awaited<ReturnType<typeof EventTicketTransactionsQrsService.getById>>[],
) {
  return qrDetails
    .filter((qr) => qr !== null && qr !== undefined)
    .map((qr) => ({
      id: qr.ticket.id,
      name: qr.ticket.name,
      quantity: qr.ticketQuantity,
      qrId: qr.id,
    }));
}

export const postEventTicketQRUndoCheckinHandler = factory.createHandlers(
  PermissionGuards.events.checkin({
    getEventId: createEventIdExtractor("body"),
  }),
  customZValidator(
    "json",
    z.object({
      organizerId: z.string().uuid(),
      eventId: z.string().uuid("Please enter a valid event ID"),
      transactionId: z.string().uuid("Please enter a valid transaction ID"),
      qrIds: z
        .string({ message: "Please enter QR code ID" })
        .uuid("Please enter a valid QR code ID")
        .array()
        .min(1, "Please enter at least one QR code ID"),
    }),
  ),
  async (c) => {
    const { qrIds, organizerId, eventId, transactionId } = c.req.valid("json");

    try {
      // Get all QR details
      const qrDetails = await Promise.all(
        qrIds.map((qrId) => EventTicketTransactionsQrsService.getById(qrId)),
      );

      // Get ticket details for all QR codes (for error responses)
      const ticketDetails = getTicketDetails(qrDetails);

      // Check if all QR codes exist
      const missingQrCodes = qrDetails.filter((qr) => !qr);
      if (missingQrCodes.length > 0) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: "One or more QR codes not found",
            payload: {
              tickets: ticketDetails,
            },
          }),
        });
      }

      // Check if all QR codes belong to the same organizer, event, and transaction
      const invalidQrCodes = qrDetails.filter(
        (qr) =>
          !qr ||
          qr.transaction.organizerId !== organizerId ||
          qr.transaction.eventId !== eventId ||
          qr.transactionId !== transactionId,
      );
      if (invalidQrCodes.length > 0) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "All QR codes must belong to the same organizer, event, and transaction",
            payload: {
              tickets: ticketDetails,
            },
          }),
        });
      }

      // Check if any QR code is not checked in
      const notCheckedInQrCodes = qrDetails.filter((qr) => !qr?.isCheckedIn);
      if (notCheckedInQrCodes.length > 0) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "One or more QR codes are not checked in",
            payload: {
              tickets: ticketDetails,
            },
          }),
        });
      }

      // Get transaction using the provided transactionId
      const transaction = await EventTicketTransactionService.getById(transactionId, {
        serialize: true,
      });

      if (!transaction) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: "Transaction not found",
            payload: {
              tickets: ticketDetails,
            },
          }),
        });
      }

      // Validate all QR codes against transaction
      for (const qr of qrDetails) {
        if (!qr) continue; // Skip null/undefined QR codes

        const cartTicketItem = transaction.cart?.items.find((item) => qr.cartItemId === item.id);
        if (!cartTicketItem) {
          throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
            res: c.json({
              message: `Ticket with ID ${qr.ticketId} was not purchased in this transaction`,
              payload: {
                firstName: transaction.customerFirstName,
                lastName: transaction.customerLastName,
                email: transaction.customerEmail,
                tickets: ticketDetails,
              },
            }),
          });
        }
      }

      // Calculate total undo quantity
      const undoQuantity = qrDetails.reduce((acc, qr) => acc + (qr?.ticketQuantity || 0), 0);

      await db.transaction(async (tx) => {
        // Process each QR code
        for (const qr of qrDetails) {
          if (!qr) continue; // Skip null/undefined QR codes

          // Find the cart item for this QR code
          const cartTicketItem = transaction.cart?.items.find((item) => qr.cartItemId === item.id);
          if (!cartTicketItem) continue; // Skip if cart item not found

          // Get checkin items for this QR code
          const checkinItems = await EventCheckinItemService.getByCartItemIdAndTicketId(
            cartTicketItem.id,
            qr.ticketId,
          );

          // Delete all checkin items for this QR code
          for (const checkinItem of checkinItems) {
            await EventCheckinItemService.deleteById(checkinItem.id, { tx });
          }
        }

        // Update checkin records
        const checkins = await EventCheckinService.getByTransactionId(transaction.id, { tx });

        for (const checkin of checkins) {
          // Get all checkin items for this checkin record
          const remainingCheckinItems = await EventCheckinItemService.getByCheckinId(checkin.id, {
            tx,
          });
          const totalCheckinQuantity = remainingCheckinItems.reduce(
            (acc, item) => acc + item.checkinQuantity,
            0,
          );

          if (totalCheckinQuantity === 0) {
            // Delete all checkin items first, then delete the checkin record
            for (const checkinItem of remainingCheckinItems) {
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

        // Update all QR codes as not checked in
        const validQrDetails = qrDetails.filter(
          (qr): qr is NonNullable<typeof qr> => qr !== null && qr !== undefined,
        );

        await Promise.all(
          validQrDetails.map((qr) =>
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

        // Calculate total purchased quantity across all cart items
        const totalPurchasedQuantity =
          transaction.cart?.items.reduce((acc, item) => acc + item.quantity, 0) || 0;

        // Get all QR codes for this transaction to determine status correctly (after updating them)
        const allQrCodesForTransaction = await EventTicketTransactionsQrsService.getByTransactionId(
          transaction.id,
        );

        // Determine checkin status - for QR-based transactions, check if all QR codes are checked in
        let checkinStatus: TicketTransactionCheckinStatus;
        if (allQrCodesForTransaction.length > 0) {
          // If there are QR codes, check if all are checked in
          const checkedInQrCodes = allQrCodesForTransaction.filter((qr) => qr.isCheckedIn).length;
          const totalQrCodes = allQrCodesForTransaction.length;

          if (checkedInQrCodes === totalQrCodes) {
            checkinStatus = TicketTransactionCheckinStatus.COMPLETE;
          } else if (checkedInQrCodes > 0) {
            checkinStatus = TicketTransactionCheckinStatus.PARTIAL;
          } else {
            checkinStatus = TicketTransactionCheckinStatus.PENDING;
          }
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

        // Prepare tickets for socket emission
        const tickets = validQrDetails.map((qr) => ({
          id: qr.ticketId,
          quantity: qr.ticketQuantity,
        }));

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
          logger.error("Failed to emit checkin event via socket", {
            module: "sockets",
            action: "emit:checkin:updated",
            error: emitErr,
            organizerId,
          });
        }
      });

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
        module: "ticket",
        action: "handler:postEventTicketQRUndoCheckin",
        error: err,
        organizerId: organizerId,
        eventId: eventId,
        transactionId: transactionId,
        qrIds: qrIds,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
