import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";
import { OrganizerService } from "@/db/services/organizer.service";
import Stripe from "@/lib/stripe";

export const postOrganizerInstantPayout = factory.createHandlers(
    PermissionGuards.payments.payouts.update(),
    customZValidator(
        "json",
        z.object({
            organizerId: z.string().uuid(),
            amount: z.number().positive({ message: "Amount must be greater than 0" }),
            currency: z.literal("usd", { errorMap: () => ({ message: "Currency must be usd" }) }),
        }),
    ),
    async (c) => {
        const { organizerId, amount, currency } = c.req.valid("json");
        try {

            const organizer = await OrganizerService.getById(organizerId);

            if (!organizer) {
                throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
                    res: c.json({ message: "Organizer not found" }),
                });
            }

            const DAILY_LIMIT = 1000 * 100;

            const stripe = new Stripe();

            const todayTotal = await stripe.getTodayInstantPayoutTotal(organizer.stripeAccountId);

            if (todayTotal + amount > DAILY_LIMIT) {
                throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
                    res: c.json({
                        message: "Daily withdrawal limit exceeded",
                    }),
                });
            }

            const withdrawalResult = await stripe.initiateInstantWithdrawal(
                organizer.stripeAccountId,
                amount,
                currency,
            );

            if (!withdrawalResult.success) {
                throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
                    res: c.json({
                        message: withdrawalResult.message,
                    }),
                });
            }

            return c.json({
                status: "success",
                payload: {
                    message: withdrawalResult.message,
                },
            });

        } catch (err) {
            if (err instanceof HTTPException) {
                throw err;
            }

            logger.error("Error initiating instant withdrawal:", {
                module: "organizer",
                action: "handler:postOrganizerInstantPayout",
                error: err,
                organizerId: organizerId,
                amount: amount,
                currency: currency,
            });

            throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
                message: "Internal server error",
            });
        }
    },
);