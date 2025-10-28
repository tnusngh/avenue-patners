import axios from "axios";
import { env } from "@/config/env";
import logger from "./logger";
import StatusCodes from "../config/status-codes";

/**
 * @description Sms class is used to interact with the Sms API
 *
 * @example
 * const sms = new Sms("+1234567890", "1234567890");
 * await sms.sendTextMessage("Hello, world!");
 */
class Sms {
  public phone: string = env.TELNYX_FROM_NUMBER;
  // public userId: string = env.OPENPHONE_USER_ID;
  private apiKey: string = env.TELNYX_API_KEY;
  private baseUrl: string = "https://api.telnyx.com/v2";

  /**
   * @description Constructor for the Sms class
   * @param phone - The phone number to send the message from
   * @param userId - The user ID to send the message to
   */
  constructor(phone?: string) {
    this.phone = phone || env.TELNYX_FROM_NUMBER;
    // this.userId = userId || env.OPENPHONE_USER_ID;
  }

  /**
   * @description Send a text message to the phone number
   * @param to - The phone number to send the message to
   * @param options - Options for the message
   * @param options.content - The message content to send
   * @returns The response from the Sms API
   */
  async sendTextMessage(to: string, options: { content: string }) {
    try {
      const res = await axios.post(
        `${this.baseUrl}/messages`,
        {
          from: this.phone,
          text: options.content,
          // inboxStatus: options.inboxStatus,
          // userId: this.userId,
          to: to,
        },
        {
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            "Content-type": "application/json",
          },
        },
      );

      logger.info(`Sent text message to ${to}`, {
        module: "sms",
        action: "sms:send",
      });

      return res;
    } catch (err: unknown) {
      logger.error("error sending text message using open phone", {
        module: "sms",
        action: "sms:send",
        error: err,
      });
      return Promise.reject({
        code: StatusCodes.SMS_FAILED,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }
}

export default Sms;
