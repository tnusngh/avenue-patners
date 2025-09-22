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

// Helper function to get ticket details
function getTicketDetails(
  qr: Awaited<ReturnType<typeof EventTicketTransactionsQrsService.getById>>,
) {
  if (!qr) {
    return null;
  }

  return {
    id: qr.ticket.id,
    name: qr.ticket.name,
    quantity: qr.ticketQuantity,
  };
}

export const postEventTicketQRUndoCheckinHandler = factory.createHandlers(
  PermissionGuards.events.checkin({
    getEventId: createEventIdExtractor("body"),
  }),
  customZValidator(
    "json",
    z.object({
      organizerId: z.string().uuid(),
      qrId: z
        .string({ message: "Please enter QR code ID" })
        .uuid("Please enter a valid QR code ID"),
    }),
  ),
  async (c) => {
    const { qrId, organizerId } = c.req.valid("json");

    try {
      const qrDetails = await EventTicketTransactionsQrsService.getById(qrId);
      const ticketDetails = getTicketDetails(qrDetails);

      if (!qrDetails) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: "QR code not found",
          }),
        });
      }

      if (organizerId !== qrDetails.transaction.organizerId) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "QR code not found",
          }),
        });
      }

      if (!qrDetails.isCheckedIn) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "QR code is not checked in",
          }),
        });
      }

      const transaction = await EventTicketTransactionService.getById(qrDetails.transactionId, {
        serialize: true,
      });

      if (!transaction) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: "Transaction not found",
          }),
        });
      }

      // Find the cart item for this QR code
      const cartTicketItem = transaction.cart?.items.find(
        (item) => qrDetails.cartItemId === item.id,
      );
      if (!cartTicketItem) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: `Ticket with ID ${qrDetails.ticketId} was not purchased in this transaction`,
            payload: {
              firstName: transaction.customerFirstName,
              lastName: transaction.customerLastName,
              email: transaction.customerEmail,
              tickets: ticketDetails,
            },
          }),
        });
      }

      // Get checkin items for this QR code
      const checkinItems = await EventCheckinItemService.getByCartItemIdAndTicketId(
        cartTicketItem.id,
        qrDetails.ticketId,
      );

      const totalCheckedInQuantity = checkinItems.reduce(
        (acc, item) => item.checkinQuantity + acc,
        0,
      );

      if (totalCheckedInQuantity <= 0) {
        throw new HTTPException(StatusCodes.HTTP_409_CONFLICT, {
          res: c.json({
            message: `No tickets for this QR code are currently checked in`,
            payload: {
              firstName: transaction.customerFirstName,
              lastName: transaction.customerLastName,
              email: transaction.customerEmail,
              tickets: ticketDetails,
            },
          }),
        });
      }

      const undoQuantity = qrDetails.ticketQuantity;

      await db.transaction(async (tx) => {
        // Delete all checkin items for this QR code
        for (const checkinItem of checkinItems) {
          await EventCheckinItemService.deleteById(checkinItem.id, { tx });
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

        // Calculate total purchased quantity across all cart items
        const totalPurchasedQuantity =
          transaction.cart?.items.reduce((acc, item) => acc + item.quantity, 0) || 0;

        // Determine checkin status
        let checkinStatus: TicketTransactionCheckinStatus;
        if (newTotalCheckinQuantity === 0) {
          checkinStatus = TicketTransactionCheckinStatus.PENDING;
        } else if (newTotalCheckinQuantity >= totalPurchasedQuantity) {
          checkinStatus = TicketTransactionCheckinStatus.COMPLETE;
        } else {
          checkinStatus = TicketTransactionCheckinStatus.PARTIAL;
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

        // Update QR code status
        await EventTicketTransactionsQrsService.update(
          qrDetails.id,
          {
            isCheckedIn: false,
            checkedInBy: null,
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

        // For backward compatibility
        const tickets = [
          {
            id: qrDetails.ticketId,
            quantity: qrDetails.ticketQuantity,
          },
        ];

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
        qrId: qrId,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
