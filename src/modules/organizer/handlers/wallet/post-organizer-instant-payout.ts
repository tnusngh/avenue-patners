import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";
import { OrganizerService } from "@/db/services/organizer.service";
import Stripe from "@/lib/stripe";
import { PayoutsService } from "@/db/services/payouts.service";

export const postOrganizerInstantPayout = factory.createHandlers(
    PermissionGuards.payments.payouts.update(),
    customZValidator(
        "json",
        z.object({
            organizerId: z.string().uuid(),
            amount: z.number().positive({ message: "Amount must be greater than 0" }),
        }),
    ),
    async (c) => {
        const { organizerId, amount } = c.req.valid("json");
        try {

            const organizer = await OrganizerService.getById(organizerId);

            if (!organizer) {
                throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
                    res: c.json({ message: "Organizer not found" }),
                });
            }

            const DAILY_LIMIT_CONNECTED_ACCOUNT = 3 * 100;
            const DAILY_LIMIT_PLATFORM = 4 * 100;

            const stripe = new Stripe();

            const payouts = await PayoutsService.getDailyInstantPayouts(new Date(), organizerId);

            // platform limit
            if (payouts.platformTotal + amount > DAILY_LIMIT_PLATFORM) {
                throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
                    res: c.json({ message: "Instant payout will be available tomorrow" }),
                });
            }

            // organizer limit
            if (payouts.organizerTotal + amount > DAILY_LIMIT_CONNECTED_ACCOUNT) {
                throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
                    res: c.json({ message: "Daily withdrawal limit exceeded" }),
                });
            }

            const withdrawalResult = await stripe.initiateInstantWithdrawal(
                organizer.stripeAccountId,
                amount,
            );

            if (!withdrawalResult.success) {
                throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
                    res: c.json({
                        message: "Not enough funds available for instant payout",
                    }),
                });
            }

            return c.json({
                message: "Instant withdrawal initiated successfully",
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
            });

            throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
                message: "Internal server error",
            });
        }
    },
);