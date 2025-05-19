import factory from "@/lib/factory";
import { enforceAuthMiddleware, customZValidator } from "@/middlewares";
import { updateCommonCountrySchema } from "../../common.schema";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { z } from "zod";
import { CommonService } from "@/db/services/common.service";
import { getUserMiddleware } from "@/middlewares/get-user.middleware";

export const updateCountryHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  customZValidator("json", updateCommonCountrySchema),
  customZValidator(
    "param",
    z.object({
      code: z.string(),
    }),
  ),
  async (c) => {
    const { code } = c.req.valid("param");
    const { name, code: newCode, nationality, currency, phoneCode } = c.req.valid("json");

    try {
      await CommonService.updateCountryByCode(code, {
        name,
        code: newCode,
        nationality,
        currency,
        phoneCode,
      });

      return c.json(
        {
          message: "Country updated successfully",
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error updating country", {
        module: "common",
        action: "handler:updateCountryHandler",
        error: err,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
