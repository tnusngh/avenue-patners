import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { OrganizerService } from "@/db/services/organizer.service";
import StripeService from "@/lib/stripe";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";

export const getOrganizerProfileHandler = factory.createHandlers(
  PermissionGuards.organizer.profileRead({ getFromAllEvents: true }),
  customZValidator("param", z.object({ organizerId: z.string().uuid() })),
  async (c) => {
    const { organizerId } = c.req.valid("param");
    try {
      const organizer = await OrganizerService.getById(organizerId, {
        serialize: true,
        withSocials: true,
        withEventStats: true,
      });

      if (!organizer) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: "organizer not found",
          }),
        });
      }

      return c.json({
        message: "organizer fetched successfully",
        payload: organizer,
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error getting organizer with id", {
        module: "organizer",
        action: "handler:getOrganizerProfileHandler",
        error: err,
        organizerId,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal Server Error",
        }),
      });
    }
  },
);

export const getOrganizerBankAccountUpdateLinkHandler = factory.createHandlers(
  PermissionGuards.payments.payouts.read(),
  customZValidator("param", z.object({ organizerId: z.string().uuid() })),
  async (c) => {
    const { organizerId } = c.req.valid("param");
    try {
      const organizer = await OrganizerService.getById(organizerId);
      if (!organizer) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: "Organizer not found" }),
        });
      }
      if (!organizer.stripeAccountId) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({ message: "Organizer does not have a Stripe account" }),
        });
      }
      // Only allow bank account update if onboarding is complete
      if (!organizer.isStripeOnboarded) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message:
              "Organizer has not completed onboarding. Please complete onboarding before updating bank account.",
          }),
        });
      }
      const stripeService = new StripeService();
      const stripeAccount = await stripeService.getAccount(organizer.stripeAccountId);
      if (
        !stripeAccount.details_submitted ||
        !stripeAccount.charges_enabled ||
        !stripeAccount.payouts_enabled
      ) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message:
              "Stripe account is not fully onboarded. Please complete onboarding in Stripe before updating bank account.",
          }),
        });
      }
      const accountLink = await stripeService.createAccountLink(
        organizer.stripeAccountId,
        "account_update",
        {
          accountType: "organizer",
        },
      );
      return c.json({
        message: "Stripe account update link generated successfully",
        payload: { accountLink: accountLink.url },
      });
    } catch (err: any) {
      if (
        err?.raw?.type === "invalid_request_error" &&
        err?.raw?.message?.includes("You cannot create `account_update` type Account Links")
      ) {
        throw new HTTPException(StatusCodes.HTTP_412_PRECONDITION_FAILED, {
          res: c.json({
            message: "Something went wrong. Please try contacting support.",
          }),
        });
      }
      throw err;
    }
  },
);
