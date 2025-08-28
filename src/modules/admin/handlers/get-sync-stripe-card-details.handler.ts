import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import factory from "@/lib/factory";
import { EventTicketTransactionService } from "@/db/services/event-ticket-transaction.service";
import StripeService from "@/lib/stripe";
import { enforceUserRoleMiddleware } from "@/middlewares/enforce-user-role.middleware";
import { UserRole } from "@/db/schema";

export const getSyncStripeCardDetailsHandler = factory.createHandlers(
  enforceUserRoleMiddleware([UserRole.SUPER_ADMIN]),
  async (c) => {
    try {
      const transactions = await EventTicketTransactionService.getAll({ withIntent: true });

      const stripeService = new StripeService();

      for (const transaction of transactions) {
        let paymentIntentFromApi;
        if (transaction?.intent?.stripeIntentId) {
          try {
            paymentIntentFromApi = await stripeService.getPaymentIntent(
              transaction.intent?.stripeIntentId,
            );
          } catch (err) {
            continue;
          }

          if (paymentIntentFromApi?.latest_charge?.payment_method_details?.card?.last4) {
            logger.info(`Updating card last four for transaction ${transaction.id}`, {
              module: "admin",
              action: "syncStripeCardDetailsWithTransactions",
              transactionId: transaction.id,
              cardLastFour: paymentIntentFromApi.latest_charge.payment_method_details.card.last4,
            });

            await EventTicketTransactionService.update(transaction.id, {
              cardLastFour: paymentIntentFromApi.latest_charge.payment_method_details.card.last4,
            });
          }
        }
      }
      return c.json(
        {
          message: "Stripe card details synced successfully",
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error syncing stripe card details with transactions", {
        module: "admin",
        action: "syncStripeCardDetailsWithTransactions",
        err,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal Server Error",
        }),
      });
    }
  },
);
