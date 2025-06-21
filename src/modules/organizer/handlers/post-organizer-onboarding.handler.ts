import factory from "@/lib/factory";
import StripeService from "@/lib/stripe";
import logger from "@/lib/logger";
import { OrganizerService } from "@/db/services/organizer.service";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { enforceAuthMiddleware, getUserMiddleware } from "@/middlewares";
import { postOnboardingSchema } from "../organizer.schema";
import { customZValidator } from "@/middlewares/validate-request.middleware";

export const postOrganizerOnboardingHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  customZValidator("json", postOnboardingSchema),
  async (c) => {
    try {
      const { organizerName, organizerEmail, organizerCountry, organizerCurrency } = c.req.valid("json");
      const user = c.get("user");

      /**
       * Assuming that the organizer name and email are unique, we can check if the organizer exists with the same name or email
       */
      const existingOrganizer = await OrganizerService.doesExist(organizerName, organizerEmail);
      if (existingOrganizer.exists) {
        if (existingOrganizer.violation === "organizerName") {
          throw new HTTPException(StatusCodes.HTTP_409_CONFLICT, {
            res: c.json({
              message: "Organizer already exists with same name",
              errors: {
                organizerName: "Organizer already exists with same name",
              },
            }),
          });
        }

        if (existingOrganizer.violation === "organizerEmail") {
          throw new HTTPException(StatusCodes.HTTP_409_CONFLICT, {
            res: c.json({
              message: "Organizer already exists with same email",
              errors: {
                organizerEmail: "Organizer already exists with same email",
              },
            }),
          });
        }
      }

      const stripeService = new StripeService();
      const account = await stripeService.createConnectedAccount("express", {
        email: organizerEmail,
        name: organizerName,
        userId: user.id,
      });
      
      const organizer = await OrganizerService.create(
        organizerName,
        organizerEmail,
        account.id,
        user.id,
        organizerCountry,
        organizerCurrency,
      );
      const accountLink = await stripeService.createAccountLink(account.id);

      logger.info("Organizer onboarding completed successfully", {
        module: "organizer",
        action: "handler:postOrganizerOnboardingHandler",
        organizerId: organizer.id,
        userId: user.id,
        accountLink: accountLink.url,
      });

      return c.json(
        {
          message: "organizer created successfully",
          payload: {
            accountLink: accountLink.url,
          },
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error creating connected account: ", {
        module: "organizer",
        action: "handler:postOrganizerOnboardingHandler",
        error: err,
      });
      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
