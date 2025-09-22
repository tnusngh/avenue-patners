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
import {
  createEventIdExtractor,
  PermissionGuards,
} from "@/middlewares/enforce-permission.middleware";
import { OrganizerMemberService } from "@/db/services/organizer-members.service";
import { io } from "@/index";
import { EventService } from "@/db/services/event.service";
import { EventTicketTransactionsQrsService } from "@/db/services/event-ticket-transactions-qr.service";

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

export const postEventTicketQRCheckinHandler = factory.createHandlers(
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

      if (qrDetails.isCheckedIn) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "QR code already checked in",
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

      // If the transaction is refunded, throw an error
      if (!transaction.isCheckinAllowed || !qrDetails.isAllowedToCheckin) {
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

      checkinItems.push({
        cartItemId: cartTicketItem.id,
        checkinQuantity: qrDetails.ticketQuantity,
        ticketId: qrDetails.ticketId,
        qrId: qrDetails.id,
      });

      const checkinQuantity = qrDetails.ticketQuantity;

      await db.transaction(async (tx) => {
        const checkin = await EventCheckinService.create(
          {
            eventId: transaction.eventId,
            transactionId: transaction.id,
            customerId: transaction.customerId,
            checkedInBy: c.var.user.id,
            checkinQuantity: checkinQuantity,
            qrId: qrDetails.id,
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

        // Calculate total checked-in quantity (existing + current checkin)
        const newTotalCheckinQuantity = transaction.checkinQuantity + checkinQuantity;

        // Determine checkin status
        let checkinStatus: TicketTransactionCheckinStatus;
        if (newTotalCheckinQuantity >= qrDetails.ticketQuantity) {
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

        await EventTicketTransactionsQrsService.update(
          qrDetails.id,
          {
            isCheckedIn: true,
            checkedInBy: c.var.user.id,
          },
          {
            tx,
          },
        );

        // Update event checkin stats using atomic increment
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

        // Use atomic increment to prevent race conditions
        await EventService.incrementStat(event.id, "totalCheckedIn", checkinQuantity, {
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
