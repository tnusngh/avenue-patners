import Stripe from "stripe";
import { env } from "@/config/env";
import logger from "./logger";

class StripeService {
  private stripe = new Stripe(env.STRIPE_LIVE_SECRET_KEY);

  /**
   * @description
   * Checks if an account is onboarded
   * Stripe docs: https://docs.stripe.com/api/accounts/retrieve
   * @param accountId - The ID of the connected account
   * @returns True if the account is onboarded, false otherwise
   * @throws An error if the account retrieval fails
   */
  async isOrganizerOnboarded(accountId: string): Promise<boolean> {
    try {
      const account = await this.stripe.accounts.retrieve(accountId);
      return account.charges_enabled && account.payouts_enabled && account.details_submitted;
    } catch (error) {
      logger.error("Error retrieving connected account:", error);
      throw error;
    }
  }

  /**
   * @description
   * Creates a connected account for a user
   * Stripe docs: https://docs.stripe.com/api/accounts/create
   * @param type - The type of account to create (express or standard)
   * @returns The connected account object
   * @throws An error if the account creation fails
   */
  async createConnectedAccount(type: "standard" | "express" = "express") {
    try {
      const account = await this.stripe.accounts.create({
        type: type,
        capabilities: {
          card_payments: {
            requested: true,
          },
          transfers: {
            requested: true,
          },
        },
      });
      return account;
    } catch (error) {
      logger.error("Error creating connected account:", error);
      throw error;
    }
  }

  /**
   * @description
   * Creates an account link for a connected account
   * Stripe docs: https://docs.stripe.com/api/account_links/create
   * @param accountId - The ID of the connected account
   * @param linkType - The type of account link to create
   * @returns The account link object
   * @throws An error if the account link creation fails
   */
  async createAccountLink(
    accountId: string,
    linkType: "account_onboarding" | "account_update" = "account_onboarding",
  ) {
    try {
      const accountLink = await this.stripe.accountLinks.create({
        account: accountId,
        refresh_url: `${env.FRONTEND_BASE_URL}/stripe-return`,
        return_url: `${env.FRONTEND_BASE_URL}/stripe-success/${accountId}`,
        type: linkType,
      });
      return accountLink;
    } catch (error) {
      logger.error("Error creating account link:", error);
      throw error;
    }
  }
}

export default StripeService;
