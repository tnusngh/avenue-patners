import nodemailer from "nodemailer";
import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";
import { env } from "@/config/env";
import logger from "@/lib/logger";

const sesClient = new SESv2Client({
  region: env.AWS_REGION,
  credentials: {
    accessKeyId: env.AWS_ACCESS_KEY_ID,
    secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
  },
});

const transporter = nodemailer.createTransport({
  SES: { sesClient, SendEmailCommand },
  sendingRate: 10,
});

/**
 * A utility class for sending emails with rate limiting and batching.
 */
export class Mailer {
  private emailQueue: Array<{
    options: {
      to: string;
      subject: string;
      html: string;
      replyTo?: string;
      attachments?: Array<{
        filename: string;
        content: string;
        encoding?: string;
        cid?: string;
      }>;
    };
    resolve: (value: boolean) => void;
    reject: (error: any) => void;
  }> = [];

  private isProcessing = false;
  private readonly RATE_LIMIT = 10; // emails per second (adjust based on your SES limits)
  private readonly BATCH_SIZE = 50; // process in batches

  /**
   * Adds email to queue and processes it with rate limiting
   */
  public async sendMail(options: {
    to: string;
    subject: string;
    html: string;
    replyTo?: string;
    attachments?: Array<{
      filename: string;
      content: string;
      encoding?: string;
      cid?: string;
    }>;
  }): Promise<boolean> {
    return new Promise((resolve, reject) => {
      this.emailQueue.push({ options, resolve, reject });
      void this.processQueue();
    });
  }

  /**
   * Processes the email queue with rate limiting
   */
  private async processQueue() {
    if (this.isProcessing || this.emailQueue.length === 0) {
      return;
    }

    this.isProcessing = true;

    try {
      while (this.emailQueue.length > 0) {
        // Process emails in batches
        const batch = this.emailQueue.splice(0, this.BATCH_SIZE);

        // Process batch with controlled concurrency
        await this.processBatch(batch);

        // Add delay between batches to respect rate limits
        if (this.emailQueue.length > 0) {
          await this.delay(1000); // 1 second delay between batches
        }
      }
    } finally {
      this.isProcessing = false;
    }
  }

  /**
   * Processes a batch of emails with controlled concurrency
   */
  private async processBatch(batch: typeof this.emailQueue) {
    const delayBetweenEmails = 1000 / this.RATE_LIMIT; // milliseconds between emails

    for (const emailItem of batch) {
      try {
        await this.sendSingleEmail(emailItem.options);
        emailItem.resolve(true);

        // Rate limiting delay
        await this.delay(delayBetweenEmails);
      } catch (error) {
        logger.error("Error sending email", {
          module: "mailer",
          action: "sendMail",
          error,
          to: emailItem.options.to,
        });
        emailItem.reject(error);
      }
    }
  }

  /**
   * Sends a single email
   */
  public async sendSingleEmail(options: {
    to: string;
    subject: string;
    html: string;
    replyTo?: string;
    attachments?: Array<any>;
  }): Promise<void> {
    try {
      await transporter.sendMail({
        from: env.AWS_FROM_EMAIL,
        to: options.to,
        subject: options.subject,
        html: options.html,
        replyTo: options.replyTo,
        attachments: options.attachments,
      });

      logger.info(`Email sent successfully to ${options.to}`, {
        module: "mailer",
        action: "sendSingleEmail",
        to: options.to,
        subject: options.subject,
      });
    } catch (error) {
      logger.error(`Failed to send email to ${options.to}`, {
        module: "mailer",
        action: "sendSingleEmail",
        error,
        to: options.to,
      });
      throw error;
    }
  }

  /**
   * Utility method to add delay
   */
  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Get queue status for monitoring
   */
  public getQueueStatus() {
    return {
      queueLength: this.emailQueue.length,
      isProcessing: this.isProcessing,
    };
  }
}

// Create a singleton instance
const mailer = new Mailer();

/**
 * Simple function to send a single email
 * @param emailData - Email configuration object
 */
export async function sendEmail(emailData: {
  to: string;
  subject: string;
  template?: string;
  data?: Record<string, any>;
  html?: string;
}) {
  let html = emailData.html;

  // If template is provided, generate HTML from template
  if (emailData.template && emailData.data) {
    html = generateEmailTemplate(emailData.template, emailData.data);
  }

  if (!html) {
    throw new Error("Either html or template with data must be provided");
  }

  await mailer.sendSingleEmail({
    to: emailData.to,
    subject: emailData.subject,
    html,
  });
}

/**
 * Generate email HTML from template and data
 */
function generateEmailTemplate(template: string, data: Record<string, any>): string {
  switch (template) {
    case "payroll-onboarding":
      return generatePayrollOnboardingTemplate(
        data as {
          employeeName: string;
          onboardingUrl: string;
          organizerName: string;
          expiresAt: string;
        },
      );
    default:
      throw new Error(`Unknown email template: ${template}`);
  }
}

/**
 * Generate payroll onboarding email template
 */
function generatePayrollOnboardingTemplate(data: {
  employeeName: string;
  onboardingUrl: string;
  organizerName: string;
  expiresAt: string;
}): string {
  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Complete Your Payment Setup</title>
      <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: #4F46E5; color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
        .content { background: #f9fafb; padding: 30px; border-radius: 0 0 8px 8px; }
        .button { display: inline-block; background: #4F46E5; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; margin: 20px 0; }
        .button:hover { background: #3730A3; }
        .warning { background: #FEF3C7; border: 1px solid #F59E0B; padding: 15px; border-radius: 6px; margin: 20px 0; }
        .footer { text-align: center; margin-top: 30px; color: #6B7280; font-size: 14px; }
      </style>
    </head>
    <body>
      <div class="header">
        <h1>Complete Your Payment Setup</h1>
        <p>Welcome to ${data.organizerName} Payroll System</p>
      </div>
      
      <div class="content">
        <h2>Hello ${data.employeeName}!</h2>
        
        <p>You've been added to our payroll system and need to complete your payment setup to receive payments.</p>
        
        <p><strong>What you need to do:</strong></p>
        <ol>
          <li>Click the button below to access Stripe's secure onboarding</li>
          <li>Verify your identity and banking information</li>
          <li>Complete the setup process</li>
        </ol>
        
        <div style="text-align: center;">
          <a href="${data.onboardingUrl}" class="button" style="background: #f3f4f6; color: #fff; border: 1px solid #4F46E5;">Complete Payment Setup</a>
        </div>
        
        <div class="warning">
          <strong>⏰ Important:</strong> This link expires on ${data.expiresAt}. If you need a new link, contact your organizer.
        </div>
        
        <p><strong>What happens next?</strong></p>
        <ul>
          <li>Once verified, you'll be able to receive payroll payments</li>
          <li>You'll receive notifications when payments are processed</li>
          <li>You can view your payment history in the system</li>
        </ul>
        
        <p>If you have any questions or need assistance, please contact your organizer.</p>
        
        <p>Best regards,<br>${data.organizerName} Team</p>
      </div>
      
      <div class="footer">
        <p>This is an automated message. Please do not reply to this email.</p>
        <p>If you didn't expect this email, please contact your organizer.</p>
      </div>
    </body>
    </html>
  `;
}

// Import OpenPhone for SMS functionality
import OpenPhone from "./open-phone";

/**
 * Send communication (email and/or SMS) based on available contact information
 * @param communicationData - Communication configuration
 */
export async function sendCommunication(communicationData: {
  email?: string;
  phone?: string;
  subject?: string;
  template?: string;
  data?: Record<string, any>;
  html?: string;
  smsContent?: string;
  organizerPhone?: string; // Phone number to send SMS from
  organizerUserId?: string; // User ID for SMS sending
}) {
  const results = {
    emailSent: false,
    smsSent: false,
    emailError: null as Error | null,
    smsError: null as Error | null,
  };

  logger.info(`sendCommunication called with data`, {
    module: "mailer",
    action: "sendCommunication",
    communicationData: {
      email: communicationData.email,
      phone: communicationData.phone,
      subject: communicationData.subject,
      template: communicationData.template,
      hasSmsContent: !!communicationData.smsContent,
      organizerPhone: communicationData.organizerPhone,
      organizerUserId: communicationData.organizerUserId,
    },
  });

  // Send email if email is provided
  if (communicationData.email) {
    logger.info(`Attempting to send email`, {
      module: "mailer",
      action: "sendCommunication",
      email: communicationData.email,
      subject: communicationData.subject,
      template: communicationData.template,
    });

    try {
      await sendEmail({
        to: communicationData.email,
        subject: communicationData.subject || "Notification from Avenue",
        template: communicationData.template,
        data: communicationData.data,
        html: communicationData.html,
      });
      results.emailSent = true;

      logger.info(`Email sent successfully`, {
        module: "mailer",
        action: "sendCommunication",
        email: communicationData.email,
      });
    } catch (error) {
      results.emailError = error as Error;
      logger.error("Failed to send email in sendCommunication", {
        module: "mailer",
        action: "sendCommunication",
        email: communicationData.email,
        error: error,
      });
    }
  } else {
    logger.info(`No email provided, skipping email sending`, {
      module: "mailer",
      action: "sendCommunication",
    });
  }

  // Send SMS if phone is provided
  if (
    communicationData.phone &&
    communicationData.smsContent &&
    communicationData.organizerPhone &&
    communicationData.organizerUserId
  ) {
    logger.info(`Attempting to send SMS`, {
      module: "mailer",
      action: "sendCommunication",
      phone: communicationData.phone,
      organizerPhone: communicationData.organizerPhone,
      organizerUserId: communicationData.organizerUserId,
      smsContent: communicationData.smsContent,
    });

    try {
      const openPhone = new OpenPhone(
        communicationData.organizerPhone,
        communicationData.organizerUserId,
      );
      await openPhone.sendTextMessage(communicationData.phone, {
        content: communicationData.smsContent,
        inboxStatus: "done",
      });
      results.smsSent = true;

      logger.info(`SMS sent successfully`, {
        module: "mailer",
        action: "sendCommunication",
        phone: communicationData.phone,
      });
    } catch (error) {
      results.smsError = error as Error;
      logger.error("Failed to send SMS in sendCommunication", {
        module: "mailer",
        action: "sendCommunication",
        phone: communicationData.phone,
        error: error,
      });
    }
  } else {
    logger.info(`SMS not sent - missing required data`, {
      module: "mailer",
      action: "sendCommunication",
      hasPhone: !!communicationData.phone,
      hasSmsContent: !!communicationData.smsContent,
      hasOrganizerPhone: !!communicationData.organizerPhone,
      hasOrganizerUserId: !!communicationData.organizerUserId,
    });
  }

  return results;
}

/**
 * Generate SMS content for payroll onboarding
 */
export function generatePayrollOnboardingSMS(data: {
  employeeName: string;
  onboardingUrl: string;
  organizerName: string;
}): string {
  return `Hi ${data.employeeName}! You've been added to ${data.organizerName} payroll system. Complete your payment setup: ${data.onboardingUrl} (Link expires in 24 hours)`;
}
