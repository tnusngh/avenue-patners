import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares/validate-request.middleware";
import { organizerIdParamSchema, memberIdParamSchema } from "../../payroll.schema";
import { PayrollService } from "@/db/services/payroll.service";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { requirePermission } from "@/middlewares/enforce-permission.middleware";
import { PermissionKey } from "@/constants/permissions";
import StripeService from "@/lib/stripe";
import { sendCommunication, generatePayrollOnboardingSMS } from "@/lib/mailer";
import { db } from "@/db/connection";
import { eq } from "drizzle-orm";

/**
 * Trigger Stripe onboarding for a payroll employee
 * Generates onboarding link and sends it via email
 *
 * @route POST /organizer/:organizerId/payroll/employees/:memberId/stripe-onboarding
 * @access Requires PAYROLL_UPDATE permission
 */
export const triggerStripeOnboardingHandler = factory.createHandlers(
  requirePermission(PermissionKey.PAYROLL_UPDATE),
  customZValidator("param", organizerIdParamSchema.merge(memberIdParamSchema)),
  async (c) => {
    try {
      const { organizerId, memberId } = c.req.valid("param");

      logger.info(`Triggering Stripe onboarding for member ${memberId}`, {
        module: "payroll",
        action: "handler:triggerStripeOnboardingHandler",
        organizerId,
        memberId,
      });

      // Get the payroll employee
      const employees = await PayrollService.getPayrollEmployees(organizerId);
      const employee = employees.find((emp) => emp.id === memberId);

      if (!employee) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: "Payroll employee not found",
            errors: { memberId: "Employee not found or not part of payroll" },
          }),
        });
      }

      // Create Stripe account if employee doesn't have one
      let stripeAccountId = employee.stripeAccountId;
      if (!stripeAccountId) {
        logger.info(`Creating Stripe account for employee ${memberId}`, {
          module: "payroll",
          action: "handler:triggerStripeOnboardingHandler",
          memberId,
          employeeEmail: employee.email,
        });

        try {
          const stripeService = new StripeService();
          const stripeAccount = await stripeService.createConnectedAccount("express", {
            email: employee.email || "temp@example.com",
            name: employee.name || "Employee",
            userId: employee.userId || "temp-user-id",
            website: undefined,
          });

          stripeAccountId = stripeAccount.id;

          // Update the member record with the new Stripe account ID
          const { organizerMembersTable } = await import("@/db/schema");
          await db
            .update(organizerMembersTable)
            .set({ stripeAccountId: stripeAccountId })
            .where(eq(organizerMembersTable.id, memberId));

          logger.info(`Created Stripe account for employee ${memberId}`, {
            module: "payroll",
            action: "handler:triggerStripeOnboardingHandler",
            memberId,
            stripeAccountId: stripeAccountId,
          });
        } catch (stripeError) {
          logger.error("Failed to create Stripe account for employee", {
            module: "payroll",
            action: "handler:triggerStripeOnboardingHandler",
            memberId,
            error: stripeError,
          });
          throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
            res: c.json({
              message: "Failed to create Stripe account for employee",
              errors: { stripe: "Unable to create payment account" },
            }),
          });
        }
      }

      // Check if already onboarded
      if (employee.isStripeOnboarded) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Employee is already onboarded with Stripe",
            errors: { onboarding: "Employee has already completed Stripe onboarding" },
          }),
        });
      }

      // Generate Stripe onboarding link
      const stripeService = new StripeService();
      let onboardingLink;

      try {
        onboardingLink = await stripeService.createAccountLink(stripeAccountId);
      } catch (stripeError) {
        logger.error("Failed to create Stripe onboarding link", {
          module: "payroll",
          action: "handler:triggerStripeOnboardingHandler",
          memberId,
          stripeAccountId: employee.stripeAccountId,
          error: stripeError,
        });
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Failed to generate Stripe onboarding link",
            errors: { stripe: "Unable to create onboarding link" },
          }),
        });
      }

      // Send dynamic communication (email and/or SMS) with onboarding link
      let communicationResults = {
        emailSent: false,
        smsSent: false,
        emailError: null as Error | null,
        smsError: null as Error | null,
      };

      // Log employee data to debug communication
      logger.info(`Employee data for communication`, {
        module: "payroll",
        action: "handler:triggerStripeOnboardingHandler",
        memberId,
        employeeData: {
          id: employee.id,
          name: employee.name,
          email: employee.email,
          phone: employee.phone,
          user: (employee as any).user,
          stripeAccountId: employee.stripeAccountId,
          isStripeOnboarded: employee.isStripeOnboarded,
        },
      });

      // Extract email and phone from employee data
      const employeeEmail = employee.email || (employee as any).user?.email;
      const employeePhone = employee.phone || (employee as any).user?.phoneNumber;

      logger.info(`Extracted contact information`, {
        module: "payroll",
        action: "handler:triggerStripeOnboardingHandler",
        memberId,
        employeeEmail,
        employeePhone,
        hasEmail: !!employeeEmail,
        hasPhone: !!employeePhone,
      });

      if (employeeEmail || employeePhone) {
        try {
          // Get organizer info for SMS sending (if needed)
          const { organizersTable } = await import("@/db/schema");
          const { eq } = await import("drizzle-orm");
          const organizer = await db
            .select()
            .from(organizersTable)
            .where(eq(organizersTable.id, organizerId))
            .limit(1);

          const organizerPhone = organizer[0]?.phone || "+1234567890"; // Fallback phone
          const organizerUserId = organizer[0]?.userId || "default-user-id"; // Fallback user ID

          logger.info(`Organizer data for SMS sending`, {
            module: "payroll",
            action: "handler:triggerStripeOnboardingHandler",
            memberId,
            organizerPhone,
            organizerUserId,
          });

          // Generate SMS content
          const smsContent = generatePayrollOnboardingSMS({
            employeeName: employee.name || "Employee",
            onboardingUrl: onboardingLink.url || "Contact your organizer for the link",
            organizerName: "Your Organization", // TODO: Get from organizer data
          });

          logger.info(`SMS content generated`, {
            module: "payroll",
            action: "handler:triggerStripeOnboardingHandler",
            memberId,
            smsContent,
          });

          communicationResults = await sendCommunication({
            email: employeeEmail || undefined,
            phone: employeePhone || undefined,
            subject: "Complete Your Payment Setup - Avenue Payroll",
            template: "payroll-onboarding",
            data: {
              employeeName: employee.name || "Employee",
              onboardingUrl: onboardingLink.url,
              organizerName: "Your Organization", // TODO: Get from organizer data
              expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toLocaleString(), // 24 hours
            },
            smsContent: smsContent,
            organizerPhone: organizerPhone,
            organizerUserId: organizerUserId,
          });

          logger.info(`Stripe onboarding communication sent`, {
            module: "payroll",
            action: "handler:triggerStripeOnboardingHandler",
            memberId,
            email: employee.email,
            phone: employee.phone,
            emailSent: communicationResults.emailSent,
            smsSent: communicationResults.smsSent,
            onboardingUrl: onboardingLink.url,
          });
        } catch (communicationError) {
          // Don't fail the request if communication fails, just log it
          logger.error("Failed to send onboarding communication", {
            module: "payroll",
            action: "handler:triggerStripeOnboardingHandler",
            memberId,
            email: employee.email,
            phone: employee.phone,
            error: communicationError,
          });
        }
      }

      logger.info(`Stripe onboarding triggered successfully for ${employee.email}`, {
        module: "payroll",
        action: "handler:triggerStripeOnboardingHandler",
        organizerId,
        memberId,
        email: employee.email,
        onboardingUrl: onboardingLink.url,
      });

      return c.json(
        {
          message: "Stripe onboarding link generated and sent via communication",
          payload: {
            memberId: employee.id,
            employeeName: employee.name,
            email: employee.email,
            phone: employee.phone,
            stripeAccountId: stripeAccountId,
            stripeAccountCreated: !employee.stripeAccountId, // Indicates if we created a new account
            onboardingUrl: onboardingLink.url, // Still return for frontend use if needed
            expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
            communicationSent: {
              email: communicationResults.emailSent,
              sms: communicationResults.smsSent,
              emailError: communicationResults.emailError?.message,
              smsError: communicationResults.smsError?.message,
            },
            instructions: [
              communicationResults.emailSent
                ? "Check your email for the Stripe onboarding link"
                : null,
              communicationResults.smsSent
                ? "Check your phone for the Stripe onboarding link"
                : null,
              "Click the link to complete your payment setup",
              "The link expires in 24 hours",
              "Contact your organizer if you need a new link",
            ].filter(Boolean),
          },
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }

      logger.error("Error in triggerStripeOnboardingHandler", {
        module: "payroll",
        action: "handler:triggerStripeOnboardingHandler",
        organizerId: c.req.valid("param").organizerId,
        memberId: c.req.valid("param").memberId,
        error: error,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error during Stripe onboarding trigger" }),
      });
    }
  },
);
