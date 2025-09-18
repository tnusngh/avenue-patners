import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";
import { OrganizerService } from "@/db/services/organizer.service";
import Stripe from "@/lib/stripe";
import { PayoutScheduleType } from "@/db/schema/organizer/organizer_settings.db";
import { OrganizerSettingsService } from "@/db/services/organizer-settings.service";

export const updateOrganizerPayoutScheduleHandlerResume = factory.createHandlers(
    PermissionGuards.payments.wallet.update(),
    customZValidator(
        "json",
        z.object({
            organizerId: z.string().uuid(),
        }),
    ),
    async (c) => {
        const { organizerId } = c.req.valid("json");
        try {

            const organizer = await OrganizerService.getById(organizerId);

            if (!organizer) {
                throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
                    res: c.json({ message: "Organizer not found" }),
                });
            }

            const stripe = new Stripe();

            await stripe.updateConnectAccountPayoutSchedule("acct_1QnwMdR75WTdb9xt", PayoutScheduleType.DAILY);

            const updatedOrganizerSetings = await OrganizerSettingsService.updateByOrganizerId(
                organizerId,
                {
                    payoutSchedule: PayoutScheduleType.DAILY,
                }
            );

            return c.json({
                status: "success",
                payload: {
                    message: "Organizer payout schedule resumed successfully",
                },
            });
        } catch (err) {
            if (err instanceof HTTPException) { 
                throw err;
            }

            logger.error("Error getting organizer payouts:", {
                module: "organizer",
                action: "handler:updateOrganizerPayoutScheduleHandlerResume",
                error: err,
                organizerId: organizerId,
            });

            throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
                message: "Internal server error",
            });
        }
    },
);