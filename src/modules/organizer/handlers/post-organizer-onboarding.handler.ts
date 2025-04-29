import factory from "@/lib/factory";
import StripeService from "@/lib/stripe";
import logger from "@/lib/logger";
import { OrganizerService } from "@/db/services/organizer.service";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { authMiddleware } from "@/middlewares";
import { postOnboardingSchema } from "../organizer.schema";
import { customZValidator } from "@/middlewares/validate-request.middleware";

export const postOrganizerOnboardingHandler = factory.createHandlers(
  authMiddleware,
  customZValidator("json", postOnboardingSchema),
  async (c) => {
    try {
      const { organizerName, organizerEmail } = c.req.valid("json");
      const userId = c.get("userId");

      // Check if organizer exists with same name or email
      const existingOrganizer = await OrganizerService.doesExist(organizerName, organizerEmail);
      if (existingOrganizer) {
        throw new HTTPException(StatusCodes.HTTP_409_CONFLICT, {
          message: "Organizer already exists with same name or email",
        });
      }

      const stripeService = new StripeService();
      const account = await stripeService.createConnectedAccount();
      await OrganizerService.create(organizerName, organizerEmail, account.id, userId);
      const accountLink = await stripeService.createAccountLink(account.id);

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
      logger.error("Error creating connected account: ", err);
      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        message: "Internal server error",
      });
    }
  },
);
