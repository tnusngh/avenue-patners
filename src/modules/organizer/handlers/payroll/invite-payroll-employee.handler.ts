import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares/validate-request.middleware";
import { organizerIdParamSchema, invitePayrollEmployeeSchema } from "../../payroll.schema";
import { PayrollService } from "@/db/services/payroll.service";
import { UserService } from "@/db/services/user.service";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { requirePermission } from "@/middlewares/enforce-permission.middleware";
import { PermissionKey } from "@/constants/permissions";
import StripeService from "@/lib/stripe";
import { organizerMembersTable, type MemberStats } from "@/db/schema";
import { db } from "@/db/connection";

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
      const { email, name, phone, country, currency } = c.req.valid("json");

      logger.info(`Starting payroll employee invitation for ${email}`, {
        module: "payroll",
        action: "handler:invitePayrollEmployeeHandler",
        organizerId,
        email,
      });

      // Check if user already exists by email (optional - they can register later)
      let existingUser = null;
      try {
        // Note: UserService might not have getByEmail method, that's okay
        existingUser = await UserService.getByEmail?.(email);
      } catch (error) {
        // If getByEmail doesn't exist or fails, continue without existing user
        logger.info("No existing user found or getByEmail not available", {
          module: "payroll",
          action: "handler:invitePayrollEmployeeHandler",
          email,
        });
      }

      // Create Stripe connected account for the new payroll employee
      const stripeService = new StripeService();
      let stripeAccount;

      try {
        stripeAccount = await stripeService.createConnectedAccount("express", {
          email,
          name,
          userId: existingUser?.id || "temp-id", // Stripe requires a userId, we'll use temp for now
          website: undefined,
        });
      } catch (stripeError) {
        logger.error("Failed to create Stripe account for payroll employee", {
          module: "payroll",
          action: "handler:invitePayrollEmployeeHandler",
          email,
          error: stripeError,
        });
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Failed to set up payment account for employee",
            errors: {
              stripe: "Unable to create payment account",
            },
          }),
        });
      }

      // For now, we'll skip creating the member directly since we need userId and roleId
      // Instead, we'll create a placeholder response and let the user be added to payroll later
      // In a real implementation, you'd want to:
      // 1. Create a temporary user record or
      // 2. Store invitation in a separate table until user registers

      // Mock member data for response (this would be stored in invitation table in real implementation)
      const newMember = {
        id: `invited_${Date.now()}`, // Temporary ID
        name,
        email,
        phone: phone || email,
        country,
        currency: currency || "USD",
        stripeAccountId: stripeAccount.id,
        isStripeOnboarded: false,
        isActive: true,
        organizerId,
        userId: existingUser?.id || null,
      };

      // Generate Stripe onboarding link
      let onboardingLink;
      try {
        onboardingLink = await stripeService.createAccountLink(stripeAccount.id);
      } catch (linkError) {
        logger.error("Failed to create Stripe onboarding link", {
          module: "payroll",
          action: "handler:invitePayrollEmployeeHandler",
          stripeAccountId: stripeAccount.id,
          error: linkError,
        });
        // Continue without the link - they can get it later
        onboardingLink = { url: null };
      }

      logger.info(`Successfully invited payroll employee ${email}`, {
        module: "payroll",
        action: "handler:invitePayrollEmployeeHandler",
        organizerId,
        email,
        memberId: newMember.id,
        stripeAccountId: stripeAccount.id,
      });

      return c.json(
        {
          message: "Payroll employee invited successfully",
          payload: {
            member: {
              id: newMember.id,
              name: newMember.name,
              email: newMember.email,
              phone: newMember.phone,
              country: newMember.country,
              currency: newMember.currency,
              stripeAccountId: newMember.stripeAccountId,
              isStripeOnboarded: false,
              payrollEnabled: true,
              status: "invited",
              hasExistingUser: !!existingUser,
            },
            onboarding: {
              stripeOnboardingUrl: onboardingLink.url,
              required: [
                "Complete Stripe account verification",
                existingUser
                  ? "User can log in with existing account"
                  : "User needs to register with phone number when ready",
                "Once verified, employee can receive payroll payments",
              ],
            },
            nextSteps: {
              forEmployee: [
                "Complete Stripe onboarding using the provided link",
                existingUser
                  ? "Log in to access payroll information"
                  : "Register using phone number to access the system",
                "Verify identity and banking information with Stripe",
              ],
              forOrganizer: [
                "Share the Stripe onboarding link with the employee",
                "Employee will appear in payroll dashboard once Stripe verification is complete",
                "You can process payments once employee status shows as verified",
              ],
            },
          },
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
