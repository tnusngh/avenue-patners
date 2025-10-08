import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares/validate-request.middleware";
import { z } from "zod";
import { REGEX_PATTERNS } from "@/constants/regex-patterns";
import { UserService } from "@/db/services/user.service";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { requirePermission } from "@/middlewares/enforce-permission.middleware";
import { PermissionKey } from "@/constants/permissions";
import StripeService, { StripeAccountType } from "@/lib/stripe";
import { OrganizerService } from "@/db/services/organizer.service";
import { sendEmail, generatePayrollOnboardingSMS } from "@/lib/mailer";
import OpenPhone from "@/lib/open-phone";
import { TeamService } from "@/db/services/team.service";
import { env } from "@/config/env";

// Schema for inviting a new payroll employee
const invitePayrollEmployeeSchema = z.object({
  email: z.string().email("Invalid email address").optional().nullable(),
  firstName: z
    .string({ required_error: "First name is required" })
    .min(1, "First name is required")
    .max(100, "First name must be less than 100 characters")
    .trim(),
  lastName: z.string().optional().nullable(),
  phone: z.string().regex(REGEX_PATTERNS.PHONE, {
    message: "Please enter phone number in correct format eg: +1234567890",
  }),
  country: z.string({ required_error: "Country is required" }).uuid("Please enter a valid country"),
  currency: z
    .string({ required_error: "Currency is required" })
    .length(3, "Currency must be a 3-letter code")
    .default("USD"),
});

// Route parameter schema
const organizerIdParamSchema = z.object({
  organizerId: z.string().uuid("Invalid organizer ID format"),
});

/**
 * Invite a new person as a payroll employee
 * Creates new team member record, sets up Stripe account, enables payroll
 *
 * @route POST /organizer/:organizerId/payroll/employees/invite
 * @access Requires PAYROLL_CREATE permission
 */
export const invitePayrollEmployeeHandler = factory.createHandlers(
  requirePermission(PermissionKey.PAYROLL_CREATE),
  customZValidator("param", organizerIdParamSchema),
  customZValidator("json", invitePayrollEmployeeSchema),
  async (c) => {
    try {
      const { organizerId } = c.req.valid("param");
      const { email, firstName, lastName, phone, country, currency } = c.req.valid("json");

      // check if user exists if not create a new user
      let existingUser = null;

      // First try to find by email
      existingUser = await UserService.getByPhoneNumber(phone);

      if (!existingUser) {
        const [newUser] = await UserService.create(phone, {
          firstName: firstName,
          lastName: lastName || undefined,
          email: email || undefined,
        });
        existingUser = newUser;
      }

      // check if user is already a payroll member
      const existingMember = await TeamService.getByOrganizerIdAndUserId(
        organizerId,
        existingUser.id,
      );

      if (existingMember && existingMember.isPayrollMember) {
        throw new HTTPException(StatusCodes.HTTP_409_CONFLICT, {
          res: c.json({
            message: "User is already a payroll member",
          }),
        });
      }

      // Create Stripe connected account for the new payroll employee
      const stripeService = new StripeService();
      const stripeAccount = await stripeService.createConnectedAccount("express", {
        email: email || "",
        name: (firstName || " " + " " + lastName || "").trim(),
        userId: existingUser?.id,
        metadata: {
          accountType: StripeAccountType.PAYROLL_EMPLOYEE,
        },
      });

      // Generate Stripe onboarding link
      const onboardingLink = await stripeService.createAccountLink(stripeAccount.id);

      let member = null;

      // If member exists and is a team member, then only update the stripe account id
      if (existingMember) {
        member = await TeamService.updateById(existingMember.id, {
          stripeAccountId: stripeAccount.id,
          isStripeOnboarded: false,
          isPayrollMember: true,
          isPayrollEnabled: true, // Enable payroll for invited employee
        });
      } else {
        member = await TeamService.createTeamMember({
          userId: existingUser.id,
          organizerId,
          firstName,
          lastName,
          email,
          phone,
          country,
          currency,
          stripeAccountId: stripeAccount.id,
          isStripeOnboarded: false,
          isActive: true,
          isPayrollMember: true,
          isPayrollEnabled: true, // Enable payroll for invited employee
          totalPayoutPaidAmount: 0,
        });
      }

      // Send communication (email and/or SMS) to the invited employee
      const employeeName = (member.firstName || "") + " " + (member.lastName || "").trim();
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toLocaleString(); // 24 hours

      // Get organizer info for communication
      const organizer = await OrganizerService.getById(organizerId);
      const organizerName = organizer?.name || "-";

      // Send email if provided
      if (email) {
        try {
          await sendEmail({
            to: email,
            subject: "Complete Your Payment Setup - Avenue Payroll",
            template: "payroll-onboarding",
            data: {
              employeeName,
              onboardingUrl: onboardingLink.url,
              organizerName,
              expiresAt,
            },
          });

          logger.info(`Payroll onboarding email sent`, {
            module: "payroll",
            action: "handler:invitePayrollEmployeeHandler",
            memberId: member.id,
            email: email,
            onboardingUrl: onboardingLink.url,
          });
        } catch (emailError) {
          logger.error("Failed to send onboarding email", {
            module: "payroll",
            action: "handler:invitePayrollEmployeeHandler",
            memberId: member.id,
            email: email,
            error: emailError,
          });
        }
      }

      // Send SMS if phone provided
      if (phone) {
        try {
          const smsContent = generatePayrollOnboardingSMS({
            employeeName,
            onboardingUrl: onboardingLink.url || "Contact your organizer for the link",
            organizerName,
          });

          const openPhone = new OpenPhone(env.OPENPHONE_FROM_NUMBER, env.OPENPHONE_USER_ID);
          await openPhone.sendTextMessage(phone, {
            content: smsContent,
            inboxStatus: "done",
          });

          logger.info(`Payroll onboarding SMS sent`, {
            module: "payroll",
            action: "handler:invitePayrollEmployeeHandler",
            memberId: member.id,
            phone: phone,
            onboardingUrl: onboardingLink.url,
          });
        } catch (smsError) {
          logger.error("Failed to send onboarding SMS", {
            module: "payroll",
            action: "handler:invitePayrollEmployeeHandler",
            memberId: member.id,
            phone: phone,
            error: smsError,
          });
        }
      }

      logger.info(`Successfully invited payroll employee ${email}`, {
        module: "payroll",
        action: "handler:invitePayrollEmployeeHandler",
        organizerId,
        email,
        memberId: member.id,
        stripeAccountId: stripeAccount.id,
      });

      return c.json(
        {
          message: "Payroll employee invited successfully",
        },
        StatusCodes.HTTP_201_CREATED,
      );
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }

      logger.error("Error in invitePayrollEmployeeHandler", {
        module: "payroll",
        action: "handler:invitePayrollEmployeeHandler",
        organizerId: c.req.valid("param").organizerId,
        error: error,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error during employee invitation" }),
      });
    }
  },
);
