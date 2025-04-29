import factory from "@/lib/factory";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";

export const postVerifyOrganizerOnboardingHandler = factory.createHandlers(async (c) => {
  try {
    const data = await c.req.json();
    return c.json(
      { message: "Organizer verified successfully", payload: { data } },
      StatusCodes.HTTP_200_OK,
    );
  } catch (err) {
    if (err instanceof HTTPException) {
      throw err;
    }
    logger.error("Error verifying connected account: ", err);
    throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
      message: "Internal server error",
    });
  }
});
