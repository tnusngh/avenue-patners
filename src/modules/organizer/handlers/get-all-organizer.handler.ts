import factory from "@/lib/factory";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { OrganizerService } from "../../../db/services/organizer.service";

export const getAllOrganizersHandler = factory.createHandlers(async (c) => {
  try {
    const organizers = await OrganizerService.getAll({
      serialize: true,
    });

    return c.json({
      message: "All organizers fetched successfully",
      payload: organizers,
    });
  } catch (err) {
    if (err instanceof HTTPException) {
      throw err;
    }

    logger.error("Error getting all organizers", {
      module: "organizer",
      action: "handler:getAllOrganizers",
      error: err,
    });

    throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
      message: "Internal server error",
    });
  }
});
