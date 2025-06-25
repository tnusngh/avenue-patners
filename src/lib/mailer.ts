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
});

/**
 * A utility class for sending emails.
 */
export class Mailer {
  /**
   * Sends an email using the specified options.
   *
   * @param {Object} options - The email options.
   * @param {string} options.to - The recipient's email address.
   * @param {string} options.subject - The subject of the email.
   * @param {string} options.html - The HTML body of the email.
   */
  public sendMail(options: { to: string; subject: string; html: string }) {
    try {
      void transporter.sendMail({
        from: env.AWS_FROM_EMAIL,
        to: options.to,
        subject: options.subject,
        html: options.html,
      });

      logger.info(`Sending email to ${options.to}`, {
        module: "mailer",
        action: "sendMail",
        to: options.to,
        subject: options.subject,
        html: options.html,
      });
    } catch (err) {
      logger.error("Error sending email", {
        module: "mailer",
        action: "sendMail",
        error: err,
      });
    }
  }
}
