import factory from "@/lib/factory";
import StripeService from "@/lib/stripe";
import logger from "@/lib/logger";
import { OrganizerService } from "@/db/services/organizer.service";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { enforceAuthMiddleware, getUserMiddleware } from "@/middlewares";
import { postOnboardingSchema } from "../organizer.schema";
import { customZValidator } from "@/middlewares/validate-request.middleware";
import { UserService } from "../../../db/services/user.service";
import { OrganizerSettingsService } from "../../../db/services/organizer-settings.service";
import { PayoutScheduleType } from "../../../db/schema/organizer/organizer_settings.db";

export const postOrganizerOnboardingHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  customZValidator("json", postOnboardingSchema),
  async (c) => {
    try {
      const {
        name,
        email,
        phone,
        bio,
        website,
        currency,
        slug,
        coverImage,
        profileImage,
        country,
      } = c.req.valid("json");
      const user = c.var.user;

      const organizerBySlug = await OrganizerService.getBySlug(slug);

      if (organizerBySlug && organizerBySlug.isStripeOnboarded === false) {
        // organizer exists but is not onboarded yet, generate stripe account link and share it on their email
        const accountLink = await new StripeService().createAccountLink(
          organizerBySlug.stripeAccountId,
          "account_onboarding",
          {
            accountType: "organizer",
          },
        );
        logger.info("Organizer onboarding not completed yet", {
          module: "organizer",
          action: "handler:postOrganizerOnboardingHandler",
          organizerId: organizerBySlug.id,
          userId: user.id,
          accountLink: accountLink.url,
        });

        // return the account link to the user
        return c.json(
          {
            message: "Organizer already exists but not onboarded yet",
            payload: {
              accountLink: accountLink.url,
              // organizer: organizerBySlug,
            },
          },
          StatusCodes.HTTP_200_OK,
        );
      }

      // Only throw conflict if organizer exists AND is already onboarded
      if (organizerBySlug && organizerBySlug.isStripeOnboarded === true) {
        throw new HTTPException(StatusCodes.HTTP_409_CONFLICT, {
          res: c.json({
            message: "Slug already taken",
            errors: {
              slug: "Slug already taken",
            },
          }),
        });
      }

      const stripeService = new StripeService();
      const account = await stripeService.createConnectedAccount("express", {
        email,
        name,
        userId: user.id,
        website,
        metadata: {
          userId: user.id,
          accountType: "Organizer",
        },
      });

      const organizer = await OrganizerService.create({
        name,
        email,
        bio,
        website,
        currency,
        slug,
        coverImage,
        profileImage,
        country,
        phone: phone ?? user.phoneNumber,
        userId: user.id,
        stripeAccountId: account.id,
      });

      // Create default organizer settings
      await OrganizerSettingsService.create({
        organizerId: organizer.id,
        payoutSchedule: PayoutScheduleType.DAILY,
      });

      const accountLink = await stripeService.createAccountLink(account.id, "account_onboarding", {
        accountType: "Organizer",
      });

      const organizers = await OrganizerService.getAllAccessibleByUserId(user.id, {
        withSocials: true,
        serialize: true,
        userRole: user.role,
      });

      // update user profile with name and email
      const userDetails = await UserService.getById(organizer.userId);

      if (userDetails) {
        const name = organizer.name.split(" ");
        await UserService.update(userDetails.id, {
          firstName: userDetails.firstName || name[0],
          lastName: userDetails.lastName || name[1] || null,
          email: userDetails.email || email,
        });
      }

      logger.info(
        `User ${user.id} has access to ${organizers.length} organizers after onboarding`,
        {
          module: "organizer",
          action: "handler:postOrganizerOnboardingHandler",
          userId: user.id,
          organizerIds: organizers.map((org) => org.id),
        },
      );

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
            organizers,
          },
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (err: any) {
      if (err instanceof HTTPException) {
        throw err;
      }

      if (
        err?.cause?.code === StatusCodes.DB_UNIQUE_VIOLATION ||
        err?.code === StatusCodes.DB_UNIQUE_VIOLATION
      ) {
        if (err.cause.constraint === "organizers_email_unique") {
          throw new HTTPException(StatusCodes.HTTP_409_CONFLICT, {
            res: c.json({
              message: "Organizer with same email already exists",
              errors: {
                email: "Organizer with same email already exists",
              },
            }),
          });
        }
      }

      if (
        err?.cause?.code === StatusCodes.DB_FOREIGN_KEY_VIOLATION ||
        err?.code === StatusCodes.DB_FOREIGN_KEY_VIOLATION
      ) {
        if (err.cause.constraint === "organizers_country_country_id_fk") {
          throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
            res: c.json({
              message: "Invalid country provided",
              errors: {
                country: "The selected country is not valid",
              },
            }),
          });
        }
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
