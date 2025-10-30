import Stripe from "stripe";
import { env } from "@/config/env";
import logger from "./logger";

export enum StripeAccountType {
  ORGANIZER = "organizer",
  PAYROLL_EMPLOYEE = "payroll_employee",
}

class StripeService {
  public stripe = new Stripe(env.STRIPE_LIVE_SECRET_KEY);
  private stripeWebhookSecret = env.STRIPE_WEBHOOK_SECRET;
  private stripeWebhookConnectSecret = env.STRIPE_WEBHOOK_CONNECT_SECRET;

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

      logger.info("Connected account retrieved:", {
        module: "stripe",
        action: "stripe:isOrganizerOnboarded",
        accountId,
        account,
      });

      return account.charges_enabled && account.payouts_enabled && account.details_submitted;
    } catch (error) {
      logger.error("Error retrieving connected account:", {
        module: "stripe",
        action: "stripe:isOrganizerOnboarded",
        error: error,
      });
      throw error;
    }
  }

  async getConnectedAccountDetails(accountId: string) {
    try {
      const account = await this.stripe.accounts.retrieve(accountId);

      logger.info("Connected account retrieved:", {
        module: "stripe",
        action: "stripe:getConnectedAccountDetails",
        accountId,
        account,
      });

      return account;
    } catch (error) {
      logger.error("Error retrieving connected account:", {
        module: "stripe",
        action: "stripe:getConnectedAccountDetails",
        error: error,
      });
      throw error;
    }
  }

  async createConnectedAccount(
    type: "standard" | "express" = "express",
    {
      email,
      name,
      userId,
      website,
      metadata,
    }: {
      email: string;
      name: string;
      userId: string;
      website?: string;
      metadata?: {
        [key: string]: string;
      };
    },
  ) {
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
        email: email,
        business_profile: {
          name: name,
          url: website,
        },
        metadata: {
          userId: userId,
          ...metadata,
        },
      });

      logger.audit("Connected account created:", {
        module: "stripe",
        action: "stripe:createConnectedAccount",
        accountId: account.id,
        account,
      });

      return account;
    } catch (error) {
      logger.error("Error creating connected account:", {
        module: "stripe",
        action: "stripe:createConnectedAccount",
        error: error,
      });
      throw error;
    }
  }

  /**
   * @description
   * Creates an account link for a connected account
   * Stripe docs: https://docs.stripe.com/api/account_links/create
   * @param accountId - The ID of the connected account
   * @param linkType - The type of account link to create
   * @param redirectParams - Additional query parameters to include in redirect URLs
   * @returns The account link object
   * @throws An error if the account link creation fails
   */
  async createAccountLink(
    accountId: string,
    linkType: "account_onboarding" | "account_update" = "account_onboarding",
    redirectParams?: {
      accountType?: string;
      [key: string]: string | undefined;
    },
  ) {
    try {
      // Build query parameters
      const baseParams = "redirected=true";
      const additionalParams = redirectParams
        ? Object.entries(redirectParams)
            .filter(([_, value]) => value !== undefined)
            .map(([key, value]) => `${key}=${encodeURIComponent(value!)}`)
            .join("&")
        : "";

      const queryString = additionalParams ? `${baseParams}&${additionalParams}` : baseParams;

      const accountLink = await this.stripe.accountLinks.create({
        account: accountId,
        refresh_url: `${env.PARTNERS_BASE_URL}?${queryString}`,
        return_url: `${env.PARTNERS_BASE_URL}?${queryString}`,
        type: linkType,
      });

      logger.audit("Account link created:", {
        module: "stripe",
        action: "stripe:createAccountLink",
        accountLink,
      });

      return accountLink;
    } catch (error) {
      logger.error("Error creating account link:", {
        module: "stripe",
        action: "stripe:createAccountLink",
        error: error,
      });
      throw error;
    }
  }

  /**
   * @description
   * Verifies a Stripe webhook event
   * Stripe docs: https://stripe.com/docs/webhooks/signatures
   * @param rawBody - The raw body of the webhook event
   * @param sig - The signature of the webhook event
   * @param type - The type of webhook event (standard or connect)
   * @returns The verified event object
   * @throws An error if the event verification fails
   */
  verifyWebhookEvent(
    rawBody: string,
    sig: string,
    type: "standard" | "connect" = "standard",
  ): Promise<Stripe.Event> {
    try {
      return Promise.resolve(
        this.stripe.webhooks.constructEvent(
          rawBody,
          sig,
          type === "standard" ? this.stripeWebhookSecret : this.stripeWebhookConnectSecret,
        ),
      );
    } catch (error) {
      logger.error("Error verifying webhook event:", {
        module: "stripe",
        action: "stripe:verifyWebhookEvent",
        error: error,
      });
      throw error;
    }
  }

  public async createConnectedAccountPaymentIntent(options: {
    /**
     * Amount in cents
     */
    amount: number;
    currency: string;
    applicationFeesAmount: number;
    connectedAccountId: string;
    customerAccountId?: string;
    description?: string;
    email?: string;
    paymentMethodTypes?: string[];
    meta?: {
      [key: string]: string;
    };
  }) {
    try {
      const paymentIntent = await this.stripe.paymentIntents.create({
        amount: options.amount,
        currency: options.currency,
        application_fee_amount: options.applicationFeesAmount,
        customer: options?.customerAccountId,
        description: options.description + "*AVENUE",
        payment_method_types: options.paymentMethodTypes,
        transfer_data: {
          destination: options.connectedAccountId,
        },
        // this property sends an email to the customer
        // receipt_email: options?.email,
        on_behalf_of: options.connectedAccountId,
        setup_future_usage: "off_session",
        metadata: options.meta,
        capture_method: "automatic",
      });

      logger.audit("Payment intent created:", {
        module: "stripe",
        action: "stripe:createConnectedAccountPaymentIntent",
        paymentIntent,
      });

      return paymentIntent;
    } catch (err) {
      logger.error("Error creating payment intent:", {
        module: "stripe",
        action: "stripe:createPaymentIntent",
        error: err,
      });

      throw err;
    }
  }

  public async createEphemeralKey(options: { customerAccountId?: string }) {
    try {
      // Validate customer ID exists
      if (!options?.customerAccountId) {
        throw new Error("Customer account ID is required for ephemeral key creation");
      }

      const ephemeralKey = await this.stripe.ephemeralKeys.create(
        { customer: options.customerAccountId },
        { apiVersion: "2024-04-10" },
      );

      return ephemeralKey;
    } catch (err) {
      logger.error("Error creating ephemeral key:", {
        module: "stripe",
        action: "stripe:createEphemeralKey",
        error: err,
      });

      throw err;
    }
  }

  public async updateConnectedAccountPaymentIntent(
    stripeIntentId: string,
    options: {
      metadata: {
        [key: string]: string;
      };
    },
  ) {
    try {
      const paymentIntent = await this.stripe.paymentIntents.update(stripeIntentId, {
        metadata: {
          ...options.metadata,
        },
      });

      logger.audit("Payment intent updated:", {
        module: "stripe",
        action: "stripe:updateConnectedAccountIntent",
        paymentIntent,
      });

      return paymentIntent;
    } catch (err) {
      logger.error("Error updating payment intent:", {
        module: "stripe",
        action: "stripe:updateConnectedAccountIntent",
        error: err,
      });

      throw err;
    }
  }

  public async createCustomerId(
    userId: string,
    options: { phoneNumber: string; email: string; name: string },
  ) {
    try {
      const customer = await this.stripe.customers.create({
        phone: options.phoneNumber,
        email: options.email,
        name: options.name,
        metadata: {
          userId,
        },
      });

      logger.audit("Customer created:", {
        module: "stripe",
        action: "stripe:createCustomerId",
        customer,
      });

      return customer.id;
    } catch (err) {
      logger.error("Error creating customer id", {
        module: "stripe",
        action: "stripe:createCustomerId",
        error: err,
      });

      throw err;
    }
  }

  public async simulatePaymentIntentState(
    intentId: string,
    paymentMethod: "pm_card_visa" | "pm_card_chargeDeclined",
  ) {
    try {
      const response = await this.stripe.paymentIntents.confirm(intentId, {
        payment_method: paymentMethod,
        expand: ["latest_charge.balance_transaction"],
        capture_method: "automatic",
      });

      logger.audit("Payment intent simulated successfully:", {
        module: "stripe",
        action: "stripe:simulatePaymentIntentSuccess",
        response,
      });

      return response;
    } catch (err) {
      logger.error("Error simulating payment intent success:", {
        module: "stripe",
        action: "stripe:simulatePaymentIntentSuccess",
        error: err,
      });

      throw err;
    }
  }

  public async getPaymentIntent(intentId: string) {
    try {
      const paymentIntent = (await this.stripe.paymentIntents.retrieve(intentId, {
        expand: ["latest_charge.balance_transaction"],
      })) as Stripe.PaymentIntent & {
        latest_charge: Stripe.Charge & {
          balance_transaction: Stripe.BalanceTransaction;
        };
      };

      logger.audit("Payment intent retrieved successfully:", {
        module: "stripe",
        action: "stripe:getPaymentIntent",
        paymentIntent,
      });

      return paymentIntent;
    } catch (err) {
      logger.error("Error getting payment intent:", {
        module: "stripe",
        action: "stripe:getPaymentIntent",
        error: err,
      });

      throw err;
    }
  }

  /**
   * @description
   * Simulates a payout to a connected account
   * Stripe docs: https://stripe.com/docs/api/payouts/create
   *
   * @param stripeConnectAccountId - The ID of the connected account to send the payout to
   * @param amount - The amount to send in cents
   */
  public async simulatePayout(stripeConnectAccountId: string, amount: number) {
    try {
      const response = await this.stripe.payouts.create(
        {
          amount,
          currency: "usd",
        },
        {
          stripeAccount: stripeConnectAccountId,
        },
      );

      logger.audit("Payout simulated successfully:", {
        module: "stripe",
        action: "stripe:simulatePayout",
        response,
        stripeConnectAccountId,
        amount,
      });

      return response;
    } catch (err) {
      logger.error("Error simulating payout:", {
        module: "stripe",
        action: "stripe:simulatePayout",
        error: err,
        stripeConnectAccountId,
        amount,
      });

      throw err;
    }
  }

  /**
   * Get bank account details for a payout
   * @param bankAccountId - The ID of the bank account (starts with 'ba_')
   * @param stripeConnectAccountId - The ID of the connected account
   */
  public async getConnectAccountBankDetails(bankAccountId: string, stripeConnectAccountId: string) {
    try {
      const bankAccount = await this.stripe.accounts.retrieveExternalAccount(
        stripeConnectAccountId,
        bankAccountId,
      );

      logger.audit("Bank account details retrieved:", {
        module: "stripe",
        action: "stripe:getConnectAccountBankDetails",
        bankAccountId,
      });

      return bankAccount;
    } catch (err) {
      logger.error("Error retrieving bank account details:", {
        module: "stripe",
        action: "stripe:getConnectAccountBankDetails",
        error: err,
        bankAccountId,
      });

      throw err;
    }
  }

  /**
   * Get balance for a connected account
   * @param stripeConnectAccountId - The ID of the connected account
   */
  public async getConnectAccountBalance(stripeConnectAccountId: string) {
    try {
      return await this.stripe.balance.retrieve(
        {
          expand: ['instant_available.net_available'],
        },
        { 
          stripeAccount: stripeConnectAccountId 
        }
      );
    } catch (err) {
      logger.error("Error retrieving bank account details:", {
        module: "stripe",
        action: "stripe:getConnectAccountBalance",
        error: err,
        stripeConnectAccountId,
      });

      throw err;
    }
  }

  /**
   * Get bank accounts for a connected account
   * @param stripeConnectAccountId - The ID of the connected account
   */
  public async getConnectAccountBankAccounts(stripeConnectAccountId: string) {
    try {
      const bankAccounts = await this.stripe.accounts.listExternalAccounts(stripeConnectAccountId, {
        object: "bank_account",
        limit: 100,
      });

      logger.audit("Bank accounts retrieved:", {
        module: "stripe",
        action: "stripe:getConnectAccountBankAccounts",
        stripeConnectAccountId,
        count: bankAccounts.data.length,
      });

      return bankAccounts.data;
    } catch (err) {
      logger.error("Error retrieving bank accounts:", {
        module: "stripe",
        action: "stripe:getConnectAccountBankAccounts",
        error: err,
        stripeConnectAccountId,
      });

      throw err;
    }
  }

  /**
   * Get the next scheduled payout for a connected account
   * @param stripeConnectAccountId - The ID of the connected account
   * @returns The next scheduled payout or null if none found
   */
  private async getNextScheduledPayout(stripeConnectAccountId: string) {
    try {
      const payouts = await this.getConnectAccountPayouts(stripeConnectAccountId, {
        limit: 10,
        status: "pending",
      });

      // Find the next payout (earliest arrival_date)
      const nextPayout = payouts
        .filter((payout) => payout.arrival_date)
        .sort((a, b) => (a.arrival_date || 0) - (b.arrival_date || 0))[0];

      if (nextPayout) {
        logger.audit("Next scheduled payout found:", {
          module: "stripe",
          action: "stripe:getNextScheduledPayout",
          stripeConnectAccountId,
          payoutId: nextPayout.id,
          amount: nextPayout.amount,
          arrivalDate: nextPayout.arrival_date,
        });
      }

      return nextPayout || null;
    } catch (err) {
      logger.error("Error retrieving next scheduled payout:", {
        module: "stripe",
        action: "stripe:getNextScheduledPayout",
        error: err,
        stripeConnectAccountId,
      });

      return null;
    }
  }

  /**
   * Get payout schedule information for a connected account
   * @param stripeConnectAccountId - The ID of the connected account
   * @returns Payout schedule information
   */
  public async getConnectAccountPayoutSchedule(stripeConnectAccountId: string) {
    try {
      const account = await this.stripe.accounts.retrieve(stripeConnectAccountId);
      const nextPayout = await this.getNextScheduledPayout(stripeConnectAccountId);

      return {
        payoutSchedule: (account as any).payout_schedule,
        payoutDelay: (account as any).payout_delay,
        nextPayoutAmount: nextPayout?.amount || null,
      };
    } catch (err) {
      logger.error("Error retrieving payout schedule:", {
        module: "stripe",
        action: "stripe:getConnectAccountPayoutSchedule",
        error: err,
        stripeConnectAccountId,
      });

      throw err;
    }
  }

  /**
   * Get all payouts for a connected account
   * @param stripeConnectAccountId - The ID of the connected account
   * @param options - Options for listing payouts
   * @returns List of payouts
   */
  public async getConnectAccountPayouts(
    stripeConnectAccountId: string,
    options: {
      limit?: number;
      status?: string;
    } = {},
  ) {
    try {
      const payouts = await this.stripe.payouts.list(
        {
          limit: options.limit || 100,
          ...(options.status && { status: options.status }),
        },
        {
          stripeAccount: stripeConnectAccountId,
        },
      );

      logger.audit("Payouts retrieved:", {
        module: "stripe",
        action: "stripe:getConnectAccountPayouts",
        stripeConnectAccountId,
        count: payouts.data.length,
      });

      return payouts.data;
    } catch (err) {
      logger.error("Error retrieving payouts:", {
        module: "stripe",
        action: "stripe:getConnectAccountPayouts",
        error: err,
        stripeConnectAccountId,
      });

      throw err;
    }
  }

  /**
   * Update payout schedule information for a connected account
   * @param stripeConnectAccountId - The ID of the connected account
   * @returns stripe payout schedule
   */
  public async updateConnectAccountPayoutSchedule(
    stripeConnectAccountId: string,
    schedule: "manual" | "daily",
  ) {
    try {
      const payoutSchedule = await this.stripe.accounts.update(stripeConnectAccountId, {
        settings: {
          payouts: {
            schedule: { interval: schedule },
          },
        },
      });

      logger.audit("Payout schedule updated:", {
        module: "stripe",
        action: "stripe:updateConnectAccountPayoutSchedule",
        stripeConnectAccountId,
      });

      return payoutSchedule;
    } catch (err) {
      logger.error("Error updating payout schedule:", {
        module: "stripe",
        action: "stripe:updateConnectAccountPayoutSchedule",
        error: err,
        stripeConnectAccountId,
      });
      throw err;
    }
  }

  /**
   * @description
   * Updates a customer's details in Stripe
   * Stripe docs: https://stripe.com/docs/api/customers/update
   * @param customerId - The ID of the customer to update
   * @param payload - The customer details to update
   * @returns The updated customer object
   * @throws An error if the customer update fails
   */
  public async updateCustomerDetails(
    customerId: string,
    payload: {
      email?: string;
      name?: string;
      phone?: string;
    },
  ) {
    try {
      const customer = await this.stripe.customers.update(customerId, {
        email: payload.email,
        name: payload.name,
        phone: payload.phone,
      });

      logger.audit("Customer details updated:", {
        module: "stripe",
        action: "stripe:updateCustomerDetails",
        customerId,
        customer,
      });

      return customer;
    } catch (err) {
      logger.error("Error updating customer details:", {
        module: "stripe",
        action: "stripe:updateCustomerDetails",
        error: err,
        customerId,
      });

      throw err;
    }
  }

  public async updateConnectedAccount(accountId: string, metadata: { [key: string]: string }) {
    try {
      const account = await this.stripe.accounts.update(accountId, { metadata });
      logger.audit("Connected account metadata updated:", {
        module: "stripe",
        action: "stripe:updateConnectedAccountById",
        accountId,
        metadata,
        account,
      });
      return account;
    } catch (err) {
      logger.error("Error updating connected account metadata:", {
        module: "stripe",
        action: "stripe:updateConnectedAccountById",
        error: err,
        accountId,
        metadata,
      });
      throw err;
    }
  }

  /**
   * Initiates a refund for a payment intent
   * @param paymentIntentId - The ID of the payment intent to refund
   * @param options - Refund options including amount and application fee handling
   * @returns The created refund object
   */
  public async initiateRefund(
    paymentIntentId: string,
    options: {
      amount: number;
      refundApplicationFee?: boolean;
      reason?: "duplicate" | "fraudulent" | "requested_by_customer";
    },
  ) {
    try {
      const refundParams: Stripe.RefundCreateParams = {
        payment_intent: paymentIntentId,
        amount: options.amount, // Amount in cents
        reason: options.reason || "requested_by_customer",
        reverse_transfer: true,
      };

      // Add refund_application_fee if requested
      if (options.refundApplicationFee) {
        refundParams.refund_application_fee = true;
      }

      const refund = await this.stripe.refunds.create(refundParams);

      logger.audit("Refund initiated successfully:", {
        module: "stripe",
        action: "stripe:initiateRefund",
        refund,
        paymentIntentId,
        options,
      });

      return refund;
    } catch (err) {
      logger.error("Error initiating refund:", {
        module: "stripe",
        action: "stripe:initiateRefund",
        error: err,
        paymentIntentId,
        options,
      });
      throw err;
    }
  }

  /**
   * Initiates a instant withdrawal
   * @param stripeConnectAccountId - The ID of the connected account
   * @param amount - The amount to withdraw
   * @returns The created withdrawal object
   */
  public async initiateInstantWithdrawal(stripeConnectAccountId: string, amount: number) {
    try {
      const account = await this.stripe.accounts.retrieve(stripeConnectAccountId);

      logger.info("Account details:", {
        module: "stripe",
        action: "stripe:initiateInstantWithdrawal",
        account,
      });
      
      if (!account.payouts_enabled) {
        return {
          success: false,
          message: "Payouts are currently disabled.",
        };
      }

      if (account.external_accounts?.data[0]?.status === "errored") {
        return {
          success: false,
          message: "Bank account is not active. Please check your account details and try again.",
        };
      }

      const balance = await this.stripe.balance.retrieve(
        {
          expand: ["instant_available.net_available"],
        },
        {
          stripeAccount: stripeConnectAccountId,
        },
      );

      const instantAvailableUsd =
        balance?.instant_available?.[0]?.net_available?.reduce(
          (acc: number, curr: any) => acc + curr.amount,
          0,
        ) ?? 0;

      if (instantAvailableUsd <= 0 || instantAvailableUsd < amount) {
        return { 
          success: false,
          message: "Not enough funds available for instant payout.",
        };
      }

      // if we use platform pricing tool
      const withdrawal = await this.stripe.payouts.create(
        {
          amount: amount,
          currency: "usd",
          method: "instant",
        },
        {
          stripeAccount: stripeConnectAccountId,
        },
      );

      return {
        success: true,
        message: "Instant withdrawal initiated successfully",
      };
    } catch (err) {
      logger.error("Error initiating instant withdrawal:", {
        module: "stripe",
        action: "stripe:initiateInstantWithdrawal",
        error: err,
        stripeConnectAccountId,
        amount,
      });
      throw err;
    }
  }

  /**
   * Public method to retrieve a Stripe account by ID
   */
  public async getAccount(accountId: string) {
    return this.stripe.accounts.retrieve(accountId);
  }

  public async createTerminalConnectionToken() {
    return this.stripe.terminal.connectionTokens.create();
  }

  public async createCharge(options: {
    amount: number;
    currency: string;
    source: string;
    description?: string;
    batchId?: string;
    metadata?: { [key: string]: string };
  }) {
    try {
      const charge = await this.stripe.charges.create({
        amount: options.amount,
        currency: options.currency.toLowerCase(),
        source: options.source,
        description: options.description,
        metadata: options.metadata,
        transfer_group: options.batchId,
      });

      logger.audit("Charge created successfully:", {
        module: "stripe",
        action: "stripe:createCharge",
        charge,
        options,
      });

      return charge;
    } catch (error) {
      logger.error("Error Initiating charge:", {
        module: "stripe",
        action: "stripe:createCharge",
        error: error,
        options,
      });
      throw error;
    }
  }

  /**
   * Create a transfer to a connected account
   * @param options - Transfer options including amount, currency, destination, and metadata
   * @returns The created transfer object
   */
  public async createTransfer(options: {
    amount: number; // Amount in cents
    currency: string;
    destination: string; // Connected account ID
    description?: string;
    batchId?: string;
    sourceAccount?: string; // Source connected account ID for account-to-account transfers
    metadata?: { [key: string]: string };
  }) {
    try {
      const transferParams: any = {
        amount: options.amount,
        currency: options.currency.toLowerCase(),
        destination: options.destination,
        description: options.description,
        metadata: options.metadata,
        transfer_group: options.batchId,
      };

      // If source account is specified, transfer from that connected account instead of platform
      if (options.sourceAccount) {
        transferParams.source_type = "bank_account";
        // Note: Stripe will handle the debit from source account's balance
      }

      const transfer = await this.stripe.transfers.create(
        transferParams,
        options.sourceAccount ? { stripeAccount: options.sourceAccount } : undefined,
      );

      logger.audit("Transfer created successfully:", {
        module: "stripe",
        action: "stripe:createTransfer",
        transfer,
        options,
      });

      return transfer;
    } catch (err) {
      logger.error("Error creating transfer:", {
        module: "stripe",
        action: "stripe:createTransfer",
        error: err,
        options,
      });
      throw err;
    }
  }

  /**
   * Transfer from platform to connected account for payroll
   * This is used when the platform acts as an intermediary for payroll payments.
   * The organizer's funds should already be on the platform via application fees
   * collected during ticket sales.
   *
   * @param options - Transfer options
   * @returns The created transfer object
   */
  public async createPayrollTransfer(options: {
    amount: number; // Amount in cents
    currency: string;
    destinationAccountId: string; // Employee's connected account ID
    description?: string;
    batchId?: string;
    metadata?: { [key: string]: string };
  }) {
    try {
      // Transfer from platform balance to employee's connected account
      const transfer = await this.stripe.transfers.create({
        amount: options.amount,
        currency: options.currency.toLowerCase(),
        destination: options.destinationAccountId,
        description: options.description || "Payroll payment",
        metadata: {
          ...options.metadata,
          paymentType: "payroll",
        },
        transfer_group: options.batchId,
      });

      logger.audit("Payroll transfer created from platform:", {
        module: "stripe",
        action: "stripe:createPayrollTransfer",
        transferId: transfer.id,
        amount: options.amount,
        destinationAccountId: options.destinationAccountId,
      });

      return transfer;
    } catch (err) {
      logger.error("Error creating payroll transfer:", {
        module: "stripe",
        action: "stripe:createPayrollTransfer",
        error: err,
        options,
      });
      throw err;
    }
  }

  /**
   * Get platform balance (not a connected account's balance)
   * @returns The platform's balance
   */
  public async getPlatformBalance() {
    try {
      const balance = await this.stripe.balance.retrieve();

      logger.audit("Platform balance retrieved:", {
        module: "stripe",
        action: "stripe:getPlatformBalance",
        available: balance.available,
        pending: balance.pending,
      });

      return balance;
    } catch (err) {
      logger.error("Error retrieving platform balance:", {
        module: "stripe",
        action: "stripe:getPlatformBalance",
        error: err,
      });
      throw err;
    }
  }
  /**
   * Calculate Stripe fee for account debit
   * Stripe charges approximately 1.5% for account debits via charges.create
   */
  private calculateDebitFee(amount: number): number {
    // Stripe's account debit fee is approximately 1.5%
    // Round up to ensure we cover the full fee
    const STRIPE_DEBIT_FEE_PERCENTAGE = 0.015;
    return Math.ceil(amount * STRIPE_DEBIT_FEE_PERCENTAGE);
  }

  /**
   * Process payroll by deducting from organizer and paying employee
   * Step 1: Transfer from organizer's account to platform account
   * Step 2: Transfer from platform account to employee's account
   */
  public async processPayrollWithDirectTransfer(options: {
    amount: number;
    currency: string;
    organizerAccountId: string;
    employeeAccountId: string;
    description?: string;
    batchId?: string;
    metadata?: { [key: string]: string };
  }) {
    try {
      // Step 1: Transfer from organizer's account to platform account
      const organizerToPlatform = await this.stripe.transfers.create(
        {
          amount: options.amount,
          currency: options.currency.toLowerCase(),
          destination: "acct_1QhbkMQxuXvSokJh", // Platform account ID acct_1QgJMCJ5DtaLPeLI acct_1SJdiCR02s71dmJ4
          description: `Payroll deduction: ${options.description || ""}`,
          metadata: {
            ...options.metadata,
            payroll_id: options.batchId || "",
            payment_source: "organizer_to_platform",
            employee_account: options.employeeAccountId,
          },
          transfer_group: options.batchId,
        },
        {
          stripeAccount: options.organizerAccountId, // Execute from organizer's account
        },
      );

      // Step 2: Transfer from platform account to employee's account
      const platformToEmployee = await this.stripe.transfers.create({
        amount: options.amount,
        currency: options.currency.toLowerCase(),
        destination: options.employeeAccountId,
        description: options.description || "Payroll payment",
        metadata: {
          ...options.metadata,
          payroll_id: options.batchId || "",
          payment_source: "platform_to_employee",
          organizer_account: options.organizerAccountId,
          organizer_transfer_id: organizerToPlatform.id,
        },
        transfer_group: options.batchId,
      });

      logger.audit("Payroll transfer completed (organizer → platform → employee):", {
        module: "stripe",
        action: "stripe:processPayrollWithDirectTransfer",
        organizerToPlatformId: organizerToPlatform.id,
        platformToEmployeeId: platformToEmployee.id,
        amount: options.amount,
        organizerAccountId: options.organizerAccountId,
        employeeAccountId: options.employeeAccountId,
        fees: 0,
        note: "Direct transfer: organizer → platform → employee (no fees)",
      });

      return {
        transfer: platformToEmployee,
        organizerTransfer: organizerToPlatform,
        id: platformToEmployee.id,
        stripeFee: 0, // No fees for transfers!
        totalCharged: options.amount,
      };
    } catch (err: any) {
      logger.error("Error processing payroll transfer:", {
        module: "stripe",
        action: "stripe:processPayrollWithDirectTransfer",
        error: err,
        errorCode: err?.code,
        errorMessage: err?.message,
        options,
      });

      throw err;
    }
  }

  /**
   * OLD METHOD: Process payroll with account debit (HAS 1.5% FEE - Use only as fallback)
   * Uses Stripe's Charges API to debit connected account
   *
   * @deprecated Use processPayrollWithDirectTransfer instead for fee-free transfers
   */
  public async processPayrollWithDebit(options: {
    amount: number;
    currency: string;
    organizerAccountId: string;
    employeeAccountId: string;
    description?: string;
    batchId?: string;
    metadata?: { [key: string]: string };
  }) {
    try {
      // Calculate Stripe fee (1.5%)
      const stripeFee = this.calculateDebitFee(options.amount);
      const totalDebitAmount = options.amount + stripeFee;

      // Step 1: Charge organizer (with fee)
      const debitCharge = await this.stripe.charges.create({
        amount: totalDebitAmount,
        currency: options.currency.toLowerCase(),
        source: options.organizerAccountId,
        description: `Payroll debit (incl. ${(stripeFee / 100).toFixed(2)} fee): ${options.description || ""}`,
        metadata: {
          ...options.metadata,
          payrollAmount: options.amount.toString(),
          stripeFee: stripeFee.toString(),
        },
        transfer_group: options.batchId,
      });

      if (debitCharge.status !== "succeeded") {
        throw new Error(`Charge failed with status: ${debitCharge.status}`);
      }

      // Step 2: Transfer to employee
      const creditTransfer = await this.stripe.transfers.create({
        amount: options.amount,
        currency: options.currency.toLowerCase(),
        destination: options.employeeAccountId,
        description: options.description || "Payroll payment",
        metadata: options.metadata,
        transfer_group: options.batchId,
      });

      logger.warn("Used charges.create method (1.5% fee applied)", {
        module: "stripe",
        action: "stripe:processPayrollWithDebit",
        stripeFee,
        totalCharged: totalDebitAmount,
      });

      return {
        debitCharge,
        creditTransfer,
        id: creditTransfer.id,
        stripeFee,
        totalCharged: totalDebitAmount,
      };
    } catch (err: any) {
      logger.error("Error in charge-based payroll:", {
        module: "stripe",
        action: "stripe:processPayrollWithDebit",
        error: err,
      });
      throw err;
    }
  }
  /**
   * Create a SetupIntent for adding payment methods
   * @param customerId - The Stripe customer ID
   * @returns The created SetupIntent
   */
  public async createSetupIntent(customerId: string) {
    try {
      const setupIntent = await this.stripe.setupIntents.create({
        customer: customerId,
        payment_method_types: ["card"],
      });

      logger.audit("SetupIntent created successfully:", {
        module: "stripe",
        action: "stripe:createSetupIntent",
        setupIntent,
        customerId,
      });

      return setupIntent;
    } catch (err) {
      logger.error("Error creating SetupIntent:", {
        module: "stripe",
        action: "stripe:createSetupIntent",
        error: err,
        customerId,
      });
      throw err;
    }
  }

  /**
   * Get payment methods for a customer
   * @param customerId - The Stripe customer ID
   * @returns List of payment methods
   */
  public async getPaymentMethods(customerId: string) {
    try {
      const paymentMethods = await this.stripe.paymentMethods.list({
        customer: customerId,
        type: "card",
      });

      logger.audit("Payment methods retrieved:", {
        module: "stripe",
        action: "stripe:getPaymentMethods",
        customerId,
        count: paymentMethods.data.length,
      });

      return paymentMethods.data;
    } catch (err) {
      logger.error("Error retrieving payment methods:", {
        module: "stripe",
        action: "stripe:getPaymentMethods",
        error: err,
        customerId,
      });
      throw err;
    }
  }

  /**
   * Detach a payment method from a customer
   * @param paymentMethodId - The payment method ID to detach
   * @returns The detached payment method
   */
  public async detachPaymentMethod(paymentMethodId: string) {
    try {
      const paymentMethod = await this.stripe.paymentMethods.detach(paymentMethodId);

      logger.audit("Payment method detached:", {
        module: "stripe",
        action: "stripe:detachPaymentMethod",
        paymentMethodId,
      });

      return paymentMethod;
    } catch (err) {
      logger.error("Error detaching payment method:", {
        module: "stripe",
        action: "stripe:detachPaymentMethod",
        error: err,
        paymentMethodId,
      });
      throw err;
    }
  }

  /**
   * Create a payment intent and transfer for topup functionality
   * @param options - Payment intent and transfer options
   * @returns Object containing payment intent and transfer details
   */
  public async createChargeAndTransfer(options: {
    amount: number; // Amount in cents
    currency: string;
    paymentMethodId: string;
    customerId: string;
    connectedAccountId: string;
    description?: string;
    metadata?: { [key: string]: string };
  }) {
    try {
      // First, create the payment intent on the platform account
      const paymentIntent = await this.stripe.paymentIntents.create({
        amount: options.amount,
        currency: options.currency.toLowerCase(),
        customer: options.customerId,
        description: options.description || "Wallet top-up",
        metadata: options.metadata,
        payment_method: options.paymentMethodId,
        payment_method_types: ["card"], // Required when automatic_payment_methods is disabled
        confirm: true,
        automatic_payment_methods: {
          enabled: false, // Disable since we're providing a specific payment method
        },
      });

      // Wait for the payment intent to be processed
      if (paymentIntent.status === "requires_action") {
        // If additional authentication is required, we need to handle it
        // For now, we'll throw an error as this requires frontend interaction
        throw new Error("Payment requires additional authentication");
      }

      if (paymentIntent.status !== "succeeded") {
        throw new Error(`Payment intent failed with status: ${paymentIntent.status}`);
      }

      logger.audit("Payment intent created for topup:", {
        module: "stripe",
        action: "stripe:createChargeAndTransfer:paymentIntent",
        paymentIntentId: paymentIntent.id,
        amount: options.amount,
      });

      // Then create the transfer to the connected account
      const transfer = await this.stripe.transfers.create({
        amount: options.amount,
        currency: options.currency.toLowerCase(),
        destination: options.connectedAccountId,
        description: options.description || "Wallet top-up",
        metadata: options.metadata,
      });

      logger.audit("Transfer created for topup:", {
        module: "stripe",
        action: "stripe:createChargeAndTransfer:transfer",
        transferId: transfer.id,
        amount: options.amount,
      });

      return {
        charge: paymentIntent, // Return payment intent as 'charge' for backward compatibility
        transfer,
      };
    } catch (err) {
      logger.error("Error creating payment intent and transfer:", {
        module: "stripe",
        action: "stripe:createChargeAndTransfer",
        error: err,
        options,
      });
      throw err;
    }
  }
}

export default StripeService;
