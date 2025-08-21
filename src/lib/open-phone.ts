import axios from "axios";
import { env } from "@/config/env";
import logger from "./logger";
import StatusCodes from "../config/status-codes";

/**
 * @description OpenPhone class is used to interact with the OpenPhone API
 *
 * @example
 * const openPhone = new OpenPhone("+1234567890", "1234567890");
 * await openPhone.sendTextMessage("Hello, world!");
 */
class OpenPhone {
  public phone: string;
  public userId: string;
  private apiKey: string = env.OPENPHONE_API_KEY;
  private baseUrl: string = "https://api.openphone.com/v1";

  /**
   * @description Constructor for the OpenPhone class
   * @param phone - The phone number to send the message from
   * @param userId - The user ID to send the message to
   */
  constructor(phone: string, userId: string) {
    this.phone = phone;
    this.userId = userId;
  }

  /**
   * @description Send a text message to the phone number
   * @param to - The phone number to send the message to
   * @param options - Options for the message
   * @param options.content - The message content to send
   * @param options.inboxStatus - The inbox status to set the message to
   * @returns The response from the OpenPhone API
   */
  async sendTextMessage(to: string, options: { content: string; inboxStatus: "done" }) {
    try {
      const res = await axios.post(
        `${this.baseUrl}/messages`,
        {
          from: this.phone,
          content: options.content,
          inboxStatus: options.inboxStatus,
          userId: this.userId,
          to: [to],
        },
        {
          headers: {
            Authorization: this.apiKey,
            "Content-type": "application/json",
          },
        },
      );

      logger.info(`Sent text message to ${to}`, {
        module: "open-phone",
        action: "open-phone:send",
      });

      return res;
    } catch (err: unknown) {
      logger.error("error sending text message using open phone", {
        module: "open-phone",
        action: "open-phone:send",
        error: err,
      });
      return Promise.reject({
        code: StatusCodes.OPEN_PHONE_FAILED,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }
}

export default OpenPhone;
