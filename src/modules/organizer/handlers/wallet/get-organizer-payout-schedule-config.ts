import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";
import { OrganizerService } from "@/db/services/organizer.service";
import Stripe from "@/lib/stripe";

export const getOrganizerPayoutScheduleConfig = factory.createHandlers(
    PermissionGuards.payments.wallet.update(),
    customZValidator(
        "param",
        z.object({
            organizerId: z.string().uuid(),
        }),
    ),
    async (c) => {
        const { organizerId } = c.req.valid("param");
        try {

            const organizer = await OrganizerService.getById(organizerId);

            if (!organizer) {
                throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
                    res: c.json({ message: "Organizer not found" }),
                });
            }

            const stripe = new Stripe();

            const accountDetails = await stripe.getConnectedAccountDetails(organizer.stripeAccountId);

            const isWithdrawInstantEnabled = accountDetails.external_accounts?.data?.some(
                (acc) =>
                    acc.available_payout_methods?.includes("instant")
            )

            return c.json({
                message: "success",
                payload: {
                    pause: accountDetails.settings?.payouts?.schedule?.interval === "manual",
                    isWithdrawInstantEnabled
                    
                },
            });
        } catch (err) {
            if (err instanceof HTTPException) {
                throw err;
            }

            logger.error("Error getting organizer account details:", {
                module: "organizer",
                action: "handler:getOrganizerPayoutScheduleConfig",
                error: err,
                organizerId: organizerId,
            });

            throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
                message: "Internal server error",
            });
        }
    },
);