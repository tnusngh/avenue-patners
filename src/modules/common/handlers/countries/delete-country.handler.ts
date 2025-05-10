import factory from "@/lib/factory";
import { authMiddleware, customZValidator } from "../../../../middlewares";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import logger from "../../../../lib/logger";
import StatusCodes from "../../../../config/status-codes";
import { CommonService } from "../../../../db/services/common.service";

export const deleteCountryHandler = factory.createHandlers(
  authMiddleware,
  customZValidator("param", z.object({ code: z.string() })),
  async (c) => {
    try {
      const { code } = c.req.valid("param");
      await CommonService.deleteCountryByCode(code);

      return c.json(
        {
          message: "Country deleted successfully",
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error deleting country", {
        module: "common",
        action: "handler:deleteCountryHandler",
        error: err,
      });

      return c.json(
        {
          message: "Internal server error",
        },
        StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR,
      );
    }
  },
);
