import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares/validate-request.middleware";
import { organizerIdParamSchema, invitePayrollEmployeeSchema } from "../../payroll.schema";
import { UserService } from "@/db/services/user.service";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { requirePermission } from "@/middlewares/enforce-permission.middleware";
import { PermissionKey } from "@/constants/permissions";
import StripeService from "@/lib/stripe";
import {
  organizerMembersTable,
  organizerMembersEventsTable,
  userTable,
  organizerRolesTable,
  organizersTable,
} from "@/db/schema";
import { db } from "@/db/connection";
import { eq, and, inArray } from "drizzle-orm";
import { sendCommunication, generatePayrollOnboardingSMS } from "@/lib/mailer";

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
      const { email, firstName, lastName, phone, country, currency, roleIds } = c.req.valid("json");

      logger.info(`Starting payroll employee invitation for ${email}`, {
        module: "payroll",
        action: "handler:invitePayrollEmployeeHandler",
        organizerId,
        email,
      });
      if (!phone) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Phone number is required",
          }),
        });
        return;
      }

      // check if user exists if not create a new user
      let existingUser = null;
      try {
        // First try to find by email
        existingUser = await UserService.getByPhoneNumber(phone);

        if (!existingUser) {
          const newUser = await UserService.create(phone, {
            firstName: firstName,
            lastName: lastName,
            email: email,
          });
          existingUser = newUser;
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
          name: (firstName || " " + " " + lastName || "").trim(),
          userId: existingUser?.id,
          metadata: {
            accountType: "Payroll Employee",
          },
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

      // Validate that the provided roles exist and belong to this organizer
      const roles = await db.query.organizerRolesTable.findMany({
        where: and(
          eq(organizerRolesTable.organizerId, organizerId),
          inArray(organizerRolesTable.id, roleIds),
        ),
      });

      if (roles.length !== roleIds.length) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "One or more roles not found or don't belong to this organizer",
            errors: {
              roleIds: "Invalid role IDs provided",
            },
          }),
        });
      }

      const [newMember] = await db
        .insert(organizerMembersTable)
        .values({
          userId,
          organizerId,
          roleId: roleIds[0], // Use the first role from frontend
          firstName: name.split(" ")[0] || name,
          lastName: name.split(" ").slice(1).join(" ") || "",
          email,
          phone: phone || email, // Use email as fallback if no phone
          country,
          currency: currency || "USD",
          stripeAccountId: stripeAccount.id,
          isStripeOnboarded: false,
          isActive: true,
          isPayrollEnabled: true,
          totalPayoutPaidAmount: 0,
        })
        .returning();

      // Add additional roles to organizer_members_events if more than one role provided
      if (roleIds.length > 1) {
        const additionalRoles = roleIds.slice(1); // Skip the first role (already used as primary)
        const eventAssignments = additionalRoles.map((roleId) => ({
          userId: userId,
          organizerId: organizerId,
          eventId: null, // Global assignment (not event-specific)
          roleId: roleId,
        }));

        await db.insert(organizerMembersEventsTable).values(eventAssignments);
      }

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
          const organizer = await db
            .select()
            .from(organizersTable)
            .where(eq(organizersTable.id, organizerId))
            .limit(1);

          const organizerPhone = organizer[0]?.phone || "+1234567890"; // Fallback phone
          const organizerUserId = organizer[0]?.userId || "default-user-id"; // Fallback user ID
          const organizerName = organizer[0]?.name || "-";

          // Generate SMS content
          const smsContent = generatePayrollOnboardingSMS({
            employeeName: (newMember.firstName || "") + " " + (newMember.lastName || "").trim(),
            onboardingUrl: onboardingLink.url || "Contact your organizer for the link",
            organizerName,
          });

          communicationResults = await sendCommunication({
            email: email,
            phone: phone,
            subject: "Complete Your Payment Setup - Avenue Payroll",
            template: "payroll-onboarding",
            data: {
              employeeName: (newMember.firstName || "") + " " + (newMember.lastName || "").trim(),
              onboardingUrl: onboardingLink.url,
              organizerName,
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
              firstName: newMember.firstName,
              lastName: newMember.lastName,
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
