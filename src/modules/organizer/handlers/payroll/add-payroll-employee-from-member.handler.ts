import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares/validate-request.middleware";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { requirePermission } from "@/middlewares/enforce-permission.middleware";
import { PermissionKey } from "@/constants/permissions";
import { TeamService } from "../../../../db/services/team.service";
import StripeService, { StripeAccountType } from "@/lib/stripe";
import { OrganizerService } from "@/db/services/organizer.service";
import { sendEmail } from "@/lib/mailer";
// import { generatePayrollOnboardingSMS } from "@/lib/mailer"; // Commented out - SMS functionality disabled
// import Sms from "@/lib/open-phone"; // Commented out - SMS functionality disabled
// import { env } from "@/config/env"; // Commented out - SMS functionality disabled

// Schema for adding a payroll employee from existing team member
const addPayrollEmployeeFromMemberSchema = z.object({
  memberId: z.string({ required_error: "Member ID is required" }).uuid("Invalid member ID format"),
});

// Route parameter schema
const organizerIdParamSchema = z.object({
  organizerId: z.string().uuid("Invalid organizer ID format"),
});

/**
 * Add an existing team member to payroll
 *
 * @route POST /organizer/:organizerId/payroll/employees/from-member
 * @access Requires PAYROLL_CREATE permission
 */
export const addPayrollEmployeeFromMemberHandler = factory.createHandlers(
  requirePermission(PermissionKey.PAYROLL_CREATE),
  customZValidator("param", organizerIdParamSchema),
  customZValidator("json", addPayrollEmployeeFromMemberSchema),
  async (c) => {
    try {
      const { organizerId } = c.req.valid("param");
      const { memberId } = c.req.valid("json");

      const member = await TeamService.getMemberById(memberId, organizerId);

      if (!member) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: "Team member not found" }),
        });
      }

      // Check if member is already a payroll member
      if (member.isPayrollEnabled) {
        throw new HTTPException(StatusCodes.HTTP_409_CONFLICT, {
          res: c.json({
            message: "Team member is already a payroll member",
          }),
        });
      }

      // Get user details for Stripe account creation
      if (!member.user) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: "User not found for this team member" }),
        });
      }

      // Validate email exists and is not empty
      const userEmail = member.email || member.user.email;
      if (!userEmail || userEmail.trim() === "") {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({ message: "Valid email is required to add member to payroll" }),
        });
      }

      // Create Stripe connected account for the payroll employee
      const stripeService = new StripeService();
      const stripeAccount = await stripeService.createConnectedAccount("express", {
        email: userEmail,
        name: (member.firstName || " " + " " + member.lastName || "").trim(),
        userId: member.user.id,
        metadata: {
          accountType: StripeAccountType.PAYROLL_EMPLOYEE,
        },
      });

      // Generate Stripe onboarding link
      const onboardingLink = await stripeService.createAccountLink(
        stripeAccount.id,
        "account_onboarding",
        {
          accountType: "payrollEmployee",
        },
      );

      // Update team member with Stripe account details and enable payroll
      await TeamService.updateById(memberId, {
        stripeAccountId: stripeAccount.id,
        isStripeOnboarded: false,
        isPayrollEnabled: true,
        isPayrollMember: true,
      });

      // Send communication (email and/or SMS) to the employee
      const employeeName = (member.firstName || "") + " " + (member.lastName || "").trim();
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toLocaleString(); // 24 hours

      // Get organizer info for communication
      const organizer = await OrganizerService.getById(organizerId);
      const organizerName = organizer?.name || "-";

      // Send email (email is already validated above)
      try {
        await sendEmail({
          to: userEmail,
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
          action: "handler:addPayrollEmployeeFromMemberHandler",
          memberId: member.id,
          email: userEmail,
          onboardingUrl: onboardingLink.url,
        });
      } catch (emailError) {
        logger.error("Failed to send onboarding email", {
          module: "payroll",
          action: "handler:addPayrollEmployeeFromMemberHandler",
          memberId: member.id,
          email: userEmail,
          error: emailError,
        });
      }

      // Send SMS if phone provided - COMMENTED OUT FOR NOW
      // if (member.phone) {
      //   try {
      //     const smsContent = generatePayrollOnboardingSMS({
      //       employeeName,
      //       onboardingUrl: onboardingLink.url || "Contact your organizer for the link",
      //       organizerName,
      //     });

      //     const openPhone = new Sms(env.OPENPHONE_FROM_NUMBER, env.OPENPHONE_USER_ID);
      //     await openPhone.sendTextMessage(member.phone, {
      //       content: smsContent,
      //       inboxStatus: "done",
      //     });

      //     logger.info(`Payroll onboarding SMS sent`, {
      //       module: "payroll",
      //       action: "handler:addPayrollEmployeeFromMemberHandler",
      //       memberId: member.id,
      //       phone: member.phone,
      //       onboardingUrl: onboardingLink.url,
      //     });
      //   } catch (smsError) {
      //     logger.error("Failed to send onboarding SMS", {
      //       module: "payroll",
      //       action: "handler:addPayrollEmployeeFromMemberHandler",
      //       memberId: member.id,
      //       phone: member.phone,
      //       error: smsError,
      //     });
      //   }
      // }

      logger.audit(`Added team member ${memberId} to payroll for organizer ${organizerId}`, {
        module: "payroll",
        action: "handler:addPayrollEmployeeFromMemberHandler",
        organizerId,
        memberId,
        stripeAccountId: stripeAccount.id,
      });

      return c.json(
        {
          message: "Team member added to payroll successfully",
          onboardingUrl: onboardingLink.url,
        },
        StatusCodes.HTTP_201_CREATED,
      );
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }

      logger.error("Error in addPayrollEmployeeFromMemberHandler", {
        module: "payroll",
        action: "handler:addPayrollEmployeeFromMemberHandler",
        organizerId: c.req.valid("param").organizerId,
        error: error,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
