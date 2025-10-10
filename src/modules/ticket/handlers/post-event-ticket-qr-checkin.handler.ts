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

export const postEventTicketQRCheckinHandler = factory.createHandlers(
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

      // Check if any QR code is already checked in
      const alreadyCheckedInQrCodes = qrDetails.filter((qr) => qr?.isCheckedIn);
      if (alreadyCheckedInQrCodes.length > 0) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "One or more QR codes already checked in",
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

      // Check if all QR codes are allowed to checkin
      const notAllowedQrCodes = qrDetails.filter((qr) => !qr || !qr.isAllowedToCheckin);
      if (!transaction.isCheckinAllowed || notAllowedQrCodes.length > 0) {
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

      // Process each QR code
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

        checkinItems.push({
          cartItemId: cartTicketItem.id,
          checkinQuantity: qr.ticketQuantity,
          ticketId: qr.ticketId,
          qrId: qr.id,
        });
      }

      const checkinQuantity = qrDetails.reduce((acc, qr) => acc + (qr?.ticketQuantity || 0), 0);

      await db.transaction(async (tx) => {
        const checkin = await EventCheckinService.create(
          {
            eventId: transaction.eventId,
            transactionId: transaction.id,
            customerId: transaction.customerId,
            checkedInBy: c.var.user.id,
            checkinQuantity: checkinQuantity,
            qrId: qrDetails[0]?.id, // Use first QR ID for backward compatibility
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

        // Filter valid QR details for later use
        const validQrDetails = qrDetails.filter(
          (qr): qr is NonNullable<typeof qr> => qr !== null && qr !== undefined,
        );

        // Calculate total checked-in quantity (existing + current checkin)
        const newTotalCheckinQuantity = transaction.checkinQuantity + checkinQuantity;

        // For QR-based checkins, we need to check if all QR codes for this transaction are checked in
        // Get all QR codes for this transaction to determine if checkin is complete
        const allQrCodesForTransaction = await EventTicketTransactionsQrsService.getByTransactionId(
          transaction.id,
        );
        const totalQrCodesForTransaction = allQrCodesForTransaction.length;

        // Count currently checked-in QR codes (before this checkin)
        const previouslyCheckedInQrCodes = allQrCodesForTransaction.filter(
          (qr) => qr.isCheckedIn,
        ).length;
        // Add the QR codes we're checking in now
        const newlyCheckedInQrCodes = validQrDetails.length;
        const totalCheckedInQrCodes = previouslyCheckedInQrCodes + newlyCheckedInQrCodes;

        // Determine checkin status based on QR codes
        let checkinStatus: TicketTransactionCheckinStatus;
        if (totalCheckedInQrCodes === totalQrCodesForTransaction) {
          checkinStatus = TicketTransactionCheckinStatus.COMPLETE;
        } else if (totalCheckedInQrCodes > 0) {
          checkinStatus = TicketTransactionCheckinStatus.PARTIAL;
        } else {
          checkinStatus = TicketTransactionCheckinStatus.PENDING;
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

        // Update all QR codes as checked in
        await Promise.all(
          validQrDetails.map((qr) =>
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
        action: "handler:postEventTicketQRCheckin",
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
