import winston from "winston";
import "winston-daily-rotate-file";
import WinstonCloudWatch from "winston-cloudwatch";
import { env } from "../config/env";

const isProduction = env.NODE_ENV === "production";
const environment = env.NODE_ENV || (isProduction ? "production" : "development");
const isCloudwatchEnabled = env.NODE_ENV === "production" || env.NODE_ENV === "alpha";

type LogModule =
  | "system"
  | "event"
  | "organizer"
  | "user"
  | "auth"
  | "http"
  | "db"
  | "session"
  | "s3"
  | "open-phone"
  | "stripe"
  | "upload";

interface LogMeta {
  module: LogModule;
  action?: string;
  userId?: string;
  [key: string]: any;
}

/**
 * Logger class
 *
 * This class is used to log messages to the console and to a file.
 * It also logs to CloudWatch if the environment is production.
 *
 */
class Logger {
  private static instance: Logger;
  private infoLogger: winston.Logger;
  private errorLogger: winston.Logger;
  private auditLogger: winston.Logger;

  private constructor() {
    const baseCloudwatchConfig = {
      awsRegion: env.AWS_REGION || "us-east-1",
      awsAccessKeyId: env.AWS_ACCESS_KEY_ID,
      awsSecretKey: env.AWS_SECRET_ACCESS_KEY,
      jsonMessage: true,
      retentionInDays: 30,
    };

    // Info Logger (for general application logs)
    this.infoLogger = winston.createLogger({
      level: isProduction ? "info" : "debug",
      defaultMeta: { module: "system", type: "info" },
      format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.errors({ stack: true }),
        winston.format.json(),
      ),
      transports: [
        ...(isCloudwatchEnabled
          ? [
              new WinstonCloudWatch({
                ...baseCloudwatchConfig,
                logGroupName: `/avenue/${environment}/api`,
                logStreamName: `info-${new Date().toISOString().split("T")[0]}`,
              }),
            ]
          : []),
        new winston.transports.Console({
          format: winston.format.combine(winston.format.colorize(), winston.format.simple()),
        }),
      ],
    });

    // Error Logger (for errors and warnings)
    this.errorLogger = winston.createLogger({
      level: "error",
      defaultMeta: { module: "system", type: "error" },
      format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.errors({ stack: true }),
        winston.format.json(),
      ),
      transports: [
        ...(isCloudwatchEnabled
          ? [
              new WinstonCloudWatch({
                ...baseCloudwatchConfig,
                logGroupName: `/avenue/${environment}/api`,
                logStreamName: `error-${new Date().toISOString().split("T")[0]}`,
              }),
            ]
          : []),
        new winston.transports.Console({
          format: winston.format.combine(winston.format.colorize(), winston.format.simple()),
        }),
      ],
    });

    // Audit Logger (for audit logs)
    this.auditLogger = winston.createLogger({
      level: "info",
      defaultMeta: { module: "system", type: "audit" },
      format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.errors({ stack: true }),
        winston.format.json(),
      ),
      transports: [
        ...(isCloudwatchEnabled
          ? [
              new WinstonCloudWatch({
                ...baseCloudwatchConfig,
                logGroupName: `/avenue/${environment}/api/audit`,
                logStreamName: `audit-${new Date().toISOString().split("T")[0]}`,
              }),
            ]
          : []),
        new winston.transports.Console({
          format: winston.format.combine(winston.format.colorize(), winston.format.simple()),
        }),
      ],
    });
  }

  /**
   * Get the singleton instance of the Logger
   * @returns The singleton instance of the Logger
   */
  public static getInstance(): Logger {
    if (!Logger.instance) {
      Logger.instance = new Logger();
    }
    return Logger.instance;
  }

  /**
   * Log an info message
   * @param message The message to log
   * @param meta The metadata to log
   */
  public info(message: string, meta: LogMeta): void {
    this.infoLogger.info(message, { ...meta, timestamp: new Date().toISOString() });
  }

  /**
   * Log an error message
   * @param message The message to log
   * @param meta The metadata to log
   */
  public error(message: string, meta: LogMeta): void {
    this.errorLogger.error(message, { ...meta, timestamp: new Date().toISOString() });
  }

  /**
   * Log an audit message
   * @param message The message to log
   * @param meta The metadata to log
   */
  public audit(message: string, meta: LogMeta): void {
    this.auditLogger.info(message, { ...meta, timestamp: new Date().toISOString() });
  }

  /**
   * Get the stream for the HTTP logger
   * @returns The stream for the HTTP logger
   */
  public getStream() {
    return {
      write: (message: string) => {
        // Parse the Morgan log message
        const logData = this.parseMorganMessage(message);
        this.info(message.trim(), {
          module: "http",
          action: "request",
          ...logData,
        });
      },
    };
  }

  /**
   * Parse the Morgan log message
   * @param message The message to parse
   * @returns The parsed log data
   */
  private parseMorganMessage(message: string) {
    // Example message format:
    // ::1 - - [10/Feb/2024:12:34:56 +0000] "GET /api/v1/users HTTP/1.1" 200 1234 "https://example.com" "Mozilla/5.0"
    const parts = message.split(" ");
    const ip = parts[0];
    const timestamp = parts[3].replace("[", "").replace("]", "");
    const method = parts[5].replace('"', "");
    const url = parts[6];
    const protocol = parts[7].replace('"', "");
    const status = parseInt(parts[8], 10);
    const responseSize = parseInt(parts[9], 10);
    const referrer = parts[10].replace('"', "");
    const userAgent = parts.slice(11).join(" ").replace('"', "");

    return {
      ip,
      timestamp,
      method,
      url,
      protocol,
      status,
      responseSize,
      referrer,
      userAgent,
    };
  }
}

// Export singleton instance
const logger = Logger.getInstance();
export const stream = logger.getStream();
export default logger;
