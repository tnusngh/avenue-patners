import { UserRole } from "@/db/schema";
import factory from "@/lib/factory";
import { enforceUserRoleMiddleware } from "@/middlewares/enforce-user-role.middleware";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { EventTicketTransactionService } from "@/db/services/event-ticket-transaction.service";
import { db } from "../../../db/connection";

export const getCalculateOrganizerShareWithoutPromoHandler = factory.createHandlers(
  enforceUserRoleMiddleware([UserRole.SUPER_ADMIN]),
  async (c) => {
    try {
      const allTransactions = await EventTicketTransactionService.getAll({
        withPromo: true,
        withCart: true,
      });

      await db.transaction(async (tx) => {
        for (const transaction of allTransactions) {
          const organizerShareWithoutPromo = transaction.cart.totalAmount;

          const updatedTransaction = await EventTicketTransactionService.update(
            transaction.id,
            {
              organizerShareWithoutPromo,
            },
            {
              tx,
            },
          );

          logger.info("Updated organizer share without promo", {
            module: "admin",
            action: "getCalculateOrganizerShareWithoutPromoHandler",
            updatedTransaction,
          });
        }
      });

      return c.json({ message: "Organizer share without promo calculated successfully" });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error calculating organizer share without promo", {
        module: "admin",
        action: "getCalculateOrganizerShareWithoutPromoHandler",
        error: err,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
