import factory from "@/lib/factory";
import {
  customZValidator,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  getUserMiddleware,
} from "@/middlewares";
import { z } from "zod";
import { enforceSameOrganizer } from "@/middlewares/enforce-same-organizer.middleware";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { OrganizerService } from "@/db/services/organizer.service";
import StripeService from "@/lib/stripe";

export const getOrganizerProfileHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  customZValidator("param", z.object({ organizerId: z.string().uuid() })),
  enforceSameOrganizer("params", "organizerId"),
  async (c) => {
    const { organizerId } = c.req.valid("param");
    try {
      const organizer = await OrganizerService.getById(organizerId, {
        serialize: true,
        withSocials: true,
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
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  customZValidator("param", z.object({ organizerId: z.string().uuid() })),
  enforceSameOrganizer("params", "organizerId"),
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
        // If in the future you want to allow onboarding + bank update in one flow,
        // you can use 'account_onboarding' as the link type here instead of throwing an error.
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
        // Comment: If you want to allow onboarding + bank update in one flow, use 'account_onboarding' here.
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
      );
      return c.json({
        message: "Stripe account update link generated successfully",
        payload: { accountLink: accountLink.url },
      });
    } catch (err: any) {
      // Check for Stripe error about account_update not allowed
      if (
        err?.raw?.type === "invalid_request_error" &&
        err?.raw?.message?.includes("You cannot create `account_update` type Account Links")
      ) {
        // Option 1: Fallback to onboarding link (uncomment if you want this)
        // const onboardingLink = await stripeService.createAccountLink(
        //   organizer.stripeAccountId,
        //   "account_onboarding"
        // );
        // return c.json({
        //   message: "Stripe requires you to complete onboarding before you can update your bank account.",
        //   payload: { accountLink: onboardingLink.url },
        // });

        // Option 2: Just return a clear error
        throw new HTTPException(StatusCodes.HTTP_412_PRECONDITION_FAILED, {
          res: c.json({
            message:
              // "Stripe does not allow updating bank account for this organizer. Please complete onboarding or contact support.",
              "Something went wrong. Please try contacting support.",
          }),
        });
      }
      throw err;
    }
  },
);
