import factory from "@/lib/factory";
import { enforceAuthMiddleware, customZValidator } from "@/middlewares";
import { postCommonCountrySchema } from "../../common.schema";
import { CommonService } from "@/db/services/common.service";
import StatusCodes from "@/config/status-codes";
import { HTTPException } from "hono/http-exception";
import { DatabaseError } from "pg";
import { getUserMiddleware } from "@/middlewares/get-user.middleware";

export const postCountryHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  customZValidator("json", postCommonCountrySchema),
  async (c) => {
    try {
      const { name, code, nationality, currency, phoneCode } = c.req.valid("json");
      await CommonService.createCountry({ name, code, nationality, currency, phoneCode });
      return c.json(
        {
          message: "Country created successfully",
        },
        StatusCodes.HTTP_201_CREATED,
      );
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      if (err instanceof DatabaseError) {
        if (err.code === StatusCodes.DB_UNIQUE_VIOLATION) {
          throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
            res: c.json({
              message: "Country already exists",
              errors: {
                code: "Country already exists",
              },
            }),
          });
        }
      }

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
