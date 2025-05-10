import factory from "@/lib/factory";
import { CommonService } from "../../../../db/services/common.service";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "../../../../lib/logger";

export const getAllCountriesHandler = factory.createHandlers(async (c) => {
  try {
    const countries = await CommonService.getAllCountries();
    return c.json({
      message: "Countries fetched successfully",
      payload: countries,
    });
  } catch (err) {
    if (err instanceof HTTPException) {
      throw err;
    }

    logger.error("Error fetching countries", {
      module: "common",
      action: "handler:getAllCountriesHandler",
      error: err,
    });

    throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
      res: c.json({
        message: "Internal server error",
      }),
    });
  }
});
