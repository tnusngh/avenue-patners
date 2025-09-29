import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import type { Stripe } from "stripe";
import { OrganizerMemberService } from "@/db/services/organizer-members.service";
import type { WebhookContext } from "@/modules/webhook/types";
import StripeService from "@/lib/stripe";

export async function handlePayrollEmployeeVerification(c: WebhookContext) {
  try {
    const event = c.get("stripeEvent");
    const capability = event.data.object as Stripe.Capability;
    const prev = (event.data.previous_attributes as Partial<Stripe.Capability>) || {};
    const accountId = capability.account as string;

    // Fetch the account to get current status
    const stripeService = new StripeService();
    let account;
    try {
      account = await stripeService.getAccount(accountId);
    } catch (error) {
      logger.error("Failed to retrieve account for payroll verification", {
        module: "payroll",
        action: "handler:handlePayrollEmployeeVerification",
        accountId,
        error,
      });
      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Failed to retrieve account information" }),
      });
    }

    // Extract metadata from the account
    const accountType = account.metadata?.accountType;
    const userId = account.metadata?.userId;

    logger.info("Capability: ", {
      module: "payroll",
      action: "handler:handlePayrollEmployeeVerification",
      capabilityId: capability.id,
      accountId: accountId,
      capabilityStatus: capability.status,
      chargesEnabled: account.charges_enabled,
      payoutsEnabled: account.payouts_enabled,
      accountType: accountType,
      userId: userId,
      metadata: account.metadata,
    });

    logger.info("Previous: ", {
      module: "payroll",
      action: "handler:handlePayrollEmployeeVerification",
      prevStatus: prev.status,
    });

    // Check if this is a payroll employee account (has stripeAccountId in our database)
    const member = await OrganizerMemberService.getByStripeAccountId(accountId);

    if (!member) {
      logger.info("Account not found in organizer members, ignoring event", {
        module: "payroll",
        action: "handler:handlePayrollEmployeeVerification",
        accountId: accountId,
      });
      return c.json(
        { message: "Account not found in organizer members, event ignored" },
        StatusCodes.HTTP_200_OK,
      );
    }

    // Check if the capability has just become active (onboarding completed)
    const isNowActive = prev.status !== "active" && capability.status === "active";
    const isNowFullyOnboarded = account.charges_enabled && account.payouts_enabled;

    if (isNowActive && isNowFullyOnboarded) {
      logger.info(
        `Stripe account "${accountId}" is now fully onboarded for payroll employee ${member.id}.`,
        {
          module: "payroll",
          action: "handler:handlePayrollEmployeeVerification",
          accountId: accountId,
          memberId: member.id,
          organizerId: member.organizerId,
        },
      );

      // Mark the payroll employee as onboarded
      await OrganizerMemberService.markAsOnboarded(accountId);

      // Update the Stripe account with member information for reference
      try {
        await stripeService.updateConnectedAccount(accountId, {
          memberId: member.id,
          organizerId: member.organizerId,
        });
      } catch (updateError) {
        // Don't fail the webhook if metadata update fails
        logger.warn("Failed to update Stripe account metadata", {
          module: "payroll",
          action: "handler:handlePayrollEmployeeVerification",
          accountId: accountId,
          memberId: member.id,
          error: updateError,
        });
      }

      logger.info("Payroll employee verification completed successfully", {
        module: "payroll",
        action: "handler:handlePayrollEmployeeVerification",
        memberId: member.id,
        organizerId: member.organizerId,
        accountId: account.id,
      });

      return c.json({ message: "Payroll employee verified successfully" }, StatusCodes.HTTP_200_OK);
    }

    return c.json(
      { message: "Event ignored - no onboarding status change", payload: event.data.object },
      StatusCodes.HTTP_200_OK,
    );
  } catch (err: any) {
    if (err instanceof HTTPException) {
      throw err;
    }
    logger.error("Error verifying payroll employee connected account:", {
      module: "payroll",
      action: "handler:handlePayrollEmployeeVerification",
      error: err,
    });
    throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
      res: c.json({ message: "Internal server error" }),
    });
  }
}
