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
import { eq } from "drizzle-orm";
import { sendEmail, sendCommunication, generatePayrollOnboardingSMS } from "@/lib/mailer";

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

      // Check if user already exists by email or phone
      let existingUser = null;
      try {
        // First try to find by email
        existingUser = await UserService.getByEmail?.(email);

        // If not found by email and we have a phone number, try by phone
        if (!existingUser && phone) {
          const { userTable } = await import("@/db/schema");
          const { eq } = await import("drizzle-orm");

          const users = await db
            .select()
            .from(userTable)
            .where(eq(userTable.phoneNumber, phone))
            .limit(1);

          if (users.length > 0) {
            existingUser = users[0];
          }
        }
      } catch (error) {
        // If user lookup fails, continue without existing user
        logger.info("No existing user found or user lookup failed", {
          module: "payroll",
          action: "handler:invitePayrollEmployeeHandler",
          email,
          phone,
          error: error,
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

      // Check if user is already a member of this organizer
      if (existingUser) {
        const { organizerMembersTable } = await import("@/db/schema");
        const { eq, and } = await import("drizzle-orm");

        const existingMember = await db
          .select()
          .from(organizerMembersTable)
          .where(
            and(
              eq(organizerMembersTable.userId, existingUser.id),
              eq(organizerMembersTable.organizerId, organizerId),
            ),
          )
          .limit(1);

        if (existingMember.length > 0) {
          throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
            res: c.json({
              message: "User is already a member of this organizer",
              errors: { member: "User already exists as a team member" },
            }),
          });
        }
      }

      // Create or get user record
      let userId = existingUser?.id;
      if (!userId) {
        // Create a temporary user record for the invited employee
        // This user will be able to log in with their phone number when they register
        const { userTable } = await import("@/db/schema");
        const [newUser] = await db
          .insert(userTable)
          .values({
            phoneNumber: phone || email, // Use phone or email as fallback
            firstName: name.split(" ")[0] || name,
            lastName: name.split(" ").slice(1).join(" ") || "",
            email: email,
            isVerified: false,
          })
          .returning();
        userId = newUser.id;
      }

      // Get or create a "Payroll Employee" role specifically
      const { organizerRolesTable } = await import("@/db/schema");
      let payrollRole;
      try {
        // First, try to find an existing "Payroll Employee" role
        const { and } = await import("drizzle-orm");
        const existingPayrollRoles = await db
          .select()
          .from(organizerRolesTable)
          .where(
            and(
              eq(organizerRolesTable.organizerId, organizerId),
              eq(organizerRolesTable.name, "Payroll Employee"),
            ),
          )
          .limit(1);

        if (existingPayrollRoles.length > 0) {
          payrollRole = existingPayrollRoles[0];
        } else {
          // Create a new "Payroll Employee" role for this organizer
          const [newRole] = await db
            .insert(organizerRolesTable)
            .values({
              organizerId,
              name: "Payroll Employee",
              description:
                "Role for payroll employees - can receive payments and manage payroll data",
              isDefault: false, // Not a default role, specific to payroll
            })
            .returning();
          payrollRole = newRole;
        }
      } catch (roleError) {
        logger.error("Failed to get or create Payroll Employee role", {
          module: "payroll",
          action: "handler:invitePayrollEmployeeHandler",
          organizerId,
          error: roleError,
        });
        throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
          res: c.json({
            message: "Failed to set up payroll employee role",
            errors: { role: "Unable to assign payroll role to employee" },
          }),
        });
      }

      // Create team member record with payroll enabled
      const memberStats: MemberStats = {
        totalPayoutPaidAmount: 0,
        payrollType: "custom",
        isPayrollEnabled: true,
      };

      const [newMember] = await db
        .insert(organizerMembersTable)
        .values({
          userId,
          organizerId,
          roleId: payrollRole.id, // Use the specific Payroll Employee role
          name,
          email,
          phone: phone || email, // Use email as fallback if no phone
          country,
          currency: currency || "USD",
          stripeAccountId: stripeAccount.id,
          isStripeOnboarded: false,
          isActive: true,
          stats: memberStats,
        })
        .returning();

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

      // Send dynamic communication (email and/or SMS) to the invited employee
      let communicationResults = {
        emailSent: false,
        smsSent: false,
        emailError: null as Error | null,
        smsError: null as Error | null,
      };

      if (email || phone) {
        try {
          // Get organizer info for SMS sending (if needed)
          const { organizersTable } = await import("@/db/schema");
          const organizer = await db
            .select()
            .from(organizersTable)
            .where(eq(organizersTable.id, organizerId))
            .limit(1);

          const organizerPhone = organizer[0]?.phone || "+1234567890"; // Fallback phone
          const organizerUserId = organizer[0]?.userId || "default-user-id"; // Fallback user ID

          // Generate SMS content
          const smsContent = generatePayrollOnboardingSMS({
            employeeName: name,
            onboardingUrl: onboardingLink.url || "Contact your organizer for the link",
            organizerName: "Your Organization", // TODO: Get from organizer data
          });

          communicationResults = await sendCommunication({
            email: email,
            phone: phone,
            subject: "Complete Your Payment Setup - Avenue Payroll",
            template: "payroll-onboarding",
            data: {
              employeeName: name,
              onboardingUrl: onboardingLink.url,
              organizerName: "Your Organization", // TODO: Get from organizer data
              expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toLocaleString(), // 24 hours
            },
            smsContent: smsContent,
            organizerPhone: organizerPhone,
            organizerUserId: organizerUserId,
          });

          logger.info(`Payroll onboarding communication sent`, {
            module: "payroll",
            action: "handler:invitePayrollEmployeeHandler",
            memberId: newMember.id,
            email: email,
            phone: phone,
            emailSent: communicationResults.emailSent,
            smsSent: communicationResults.smsSent,
            onboardingUrl: onboardingLink.url,
          });
        } catch (communicationError) {
          // Don't fail the request if communication fails, just log it
          logger.error("Failed to send onboarding communication", {
            module: "payroll",
            action: "handler:invitePayrollEmployeeHandler",
            memberId: newMember.id,
            email: email,
            phone: phone,
            error: communicationError,
          });
        }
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
              communicationSent: {
                email: communicationResults.emailSent,
                sms: communicationResults.smsSent,
                emailError: communicationResults.emailError?.message,
                smsError: communicationResults.smsError?.message,
              },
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
