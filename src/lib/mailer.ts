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
  private async sendSingleEmail(options: {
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
