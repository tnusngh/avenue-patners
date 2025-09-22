import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";
import { OrganizerService } from "@/db/services/organizer.service";
import { OrganizerSettingsService } from "@/db/services/organizer-settings.service";
import { PayoutScheduleType } from "@/db/schema/organizer/organizer_settings.db";
import Stripe from "@/lib/stripe";

export const updateOrganizerPayoutScheduleHandler = factory.createHandlers(
    PermissionGuards.payments.wallet.update(),
    customZValidator(
        "json",
        z.object({
            organizerId: z.string().uuid(),
            payoutSchedule: z.nativeEnum(PayoutScheduleType,{
                message: "Payout schedule can be either daily or manual",
            }),
        }),
    ),
    async (c) => {
        const { organizerId, payoutSchedule } = c.req.valid("json");
        try {

            const organizer = await OrganizerService.getById(organizerId);

            if (!organizer) {
                throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
                    res: c.json({ message: "Organizer not found" }),
                });
            }

            const stripe = new Stripe();

            await stripe.updateConnectAccountPayoutSchedule(organizer.stripeAccountId, payoutSchedule);

            const existingOrganizerSettings = await OrganizerSettingsService.getByOrganizerId(organizerId);

            if(existingOrganizerSettings.length > 0) {
                await OrganizerSettingsService.updateByOrganizerId(organizerId, {
                    payoutSchedule
                });
            } else {
                await OrganizerSettingsService.create({
                    organizerId,
                    payoutSchedule
                });
            }

            return c.json({
                status: "success",
                payload: {
                    payoutSchedule,
                    message: `Organizer payout schedule updated successfully`,
                },
            });
        } catch (err) {
            if (err instanceof HTTPException) {
                throw err;
            }

            logger.error("Error getting organizer payouts:", {
                module: "organizer",
                action: "handler:updateOrganizerPayoutScheduleHandlerPause",
                error: err,
                organizerId: organizerId,
            });

            throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
                message: "Internal server error",
            });
        }
    },
);