import factory from "@/lib/factory";
import { enforceUserRoleMiddleware } from "@/middlewares/enforce-user-role.middleware";
import { UserRole } from "@/db/schema";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { EventTicketTransactionService } from "@/db/services/event-ticket-transaction.service";
import { EventTicketTransactionsQrsService } from "@/db/services/event-ticket-transactions-qr.service";
import { EventCheckinService } from "@/db/services/event-checkin.service";

interface CheckinInfo {
  isCheckedIn: boolean;
  checkedInBy: string | null;
  checkinQuantity: number;
}

async function getCheckinInfoForTransaction(transactionId: string): Promise<CheckinInfo> {
  try {
    const checkins = await EventCheckinService.getByTransactionId(transactionId);

    if (checkins.length === 0) {
      return {
        isCheckedIn: false,
        checkedInBy: null,
        checkinQuantity: 0,
      };
    }

    // Get the latest checkin to determine who checked in
    const latestCheckin = checkins[checkins.length - 1];
    const totalCheckinQuantity = checkins.reduce(
      (sum, checkin) => sum + checkin.checkinQuantity,
      0,
    );

    return {
      isCheckedIn: totalCheckinQuantity > 0,
      checkedInBy: latestCheckin.checkedInBy,
      checkinQuantity: totalCheckinQuantity,
    };
  } catch (error) {
    logger.error("Error getting checkin info for transaction", {
      module: "admin",
      action: "getCheckinInfoForTransaction",
      error,
      transactionId,
    });
    return {
      isCheckedIn: false,
      checkedInBy: null,
      checkinQuantity: 0,
    };
  }
}

async function createQrsForTransaction(transaction: any, checkinInfo: CheckinInfo): Promise<void> {
  try {
    if (!transaction.cart?.items) {
      logger.warn("Transaction has no cart items, skipping", {
        module: "admin",
        action: "createQrsForTransaction",
        transactionId: transaction.id,
      });
      return;
    }

    const qrRecords = [];
    const tickets = transaction.cart.items;
    let qrIndex = 1;

    for (const ticket of tickets) {
      // Create one QR record for each individual ticket
      for (let i = 0; i < ticket.quantity; i++) {
        qrRecords.push({
          transactionId: transaction.id,
          ticketId: ticket.ticketId,
          cartItemId: ticket.id,
          ticketQuantity: 1,
          isCheckedIn: checkinInfo.isCheckedIn,
          isAllowedToCheckin: true,
          checkedInBy: checkinInfo.checkedInBy,
          index: qrIndex,
        });
        qrIndex++;
      }
    }

    if (qrRecords.length > 0) {
      await EventTicketTransactionsQrsService.create(qrRecords);

      logger.info("Created QRs for transaction", {
        module: "admin",
        action: "createQrsForTransaction",
        transactionId: transaction.id,
        qrCount: qrRecords.length,
        isCheckedIn: checkinInfo.isCheckedIn,
        checkedInBy: checkinInfo.checkedInBy,
      });
    }
  } catch (error) {
    logger.error("Error creating QRs for transaction", {
      module: "admin",
      action: "createQrsForTransaction",
      error,
      transactionId: transaction.id,
    });
    throw error;
  }
}

export const getCreateTicketQrsHandler = factory.createHandlers(
  enforceUserRoleMiddleware([UserRole.SUPER_ADMIN]),
  async (c) => {
    try {
      logger.info("Starting QR creation for old tickets via admin endpoint", {
        module: "admin",
        action: "handler:getCreateTicketQrsHandler",
      });

      // Get all transactions with their QR data
      const allTransactions = await EventTicketTransactionService.getAll({
        withQrs: true,
        withCart: true,
      });

      // Filter transactions that don't have any QRs
      const transactionsWithoutQrs = allTransactions.filter(
        (transaction) => !transaction.qrs || transaction.qrs.length === 0,
      );

      logger.info("Found transactions without QRs", {
        module: "admin",
        action: "handler:getCreateTicketQrsHandler",
        totalTransactions: allTransactions.length,
        transactionsWithoutQrs: transactionsWithoutQrs.length,
      });

      if (transactionsWithoutQrs.length === 0) {
        return c.json({
          message: "No transactions found without QRs. All tickets already have QR codes.",
          success: true,
          totalProcessed: 0,
          successCount: 0,
          errorCount: 0,
        });
      }

      let successCount = 0;
      let errorCount = 0;

      // Process each transaction
      for (const transaction of transactionsWithoutQrs) {
        try {
          logger.info("Processing transaction", {
            module: "admin",
            action: "handler:getCreateTicketQrsHandler",
            transactionId: transaction.id,
            customerEmail: transaction.customerEmail,
            transactionNumber: transaction.transactionNumber,
          });

          // Get checkin information for this transaction
          const checkinInfo = await getCheckinInfoForTransaction(transaction.id);

          // Create QRs for this transaction
          await createQrsForTransaction(transaction, checkinInfo);

          successCount++;
        } catch (error) {
          errorCount++;
          logger.error("Failed to process transaction", {
            module: "admin",
            action: "handler:getCreateTicketQrsHandler",
            error,
            transactionId: transaction.id,
          });
        }
      }

      logger.info("QR creation migration completed", {
        module: "admin",
        action: "handler:getCreateTicketQrsHandler",
        totalProcessed: transactionsWithoutQrs.length,
        successCount,
        errorCount,
      });

      return c.json({
        message: "QR codes created successfully for old tickets",
        success: true,
        totalProcessed: transactionsWithoutQrs.length,
        successCount,
        errorCount,
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error creating ticket qrs for old tickets", {
        module: "admin",
        action: "handler:getCreateTicketQrsHandler",
        error: err,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
          error: err instanceof Error ? err.message : "Unknown error",
        }),
      });
    }
  },
);
