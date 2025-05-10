import factory from "@/lib/factory";
import StatusCodes from "@/config/status-codes";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import timezones from "@/constants/timezones";

/**
 * Get all timezones
 *
 * This handler returns all timezones available in the system.
 *
 * @param c - The context object
 * @returns A JSON response containing the timezones
 */
export const getAllTimezonesHandler = factory.createHandlers((c) => {
  try {
    return c.json({
      message: "Timezones fetched successfully",
      payload: timezones,
    });
  } catch (err) {
    if (err instanceof HTTPException) {
      throw err;
    }

    logger.error("Error getting all timezones", {
      module: "common",
      action: "get-all-timezones",
      error: err,
    });

    return c.json(
      {
        message: "Internal server error",
      },
      StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR,
    );
  }
});
