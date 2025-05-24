import factory from "@/lib/factory";
import logger from "@/lib/logger";
import { EventService } from "@/db/services/event.service";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { enforceAuthMiddleware, enforceOrganizerMiddleware } from "@/middlewares";
import { getUserMiddleware } from "@/middlewares/get-user.middleware";

export const deleteEventHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  async (c) => {
    try {
      const slug = c.req.param("slug");
      if (!slug) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({ message: "Slug is required" }),
        });
      }

      await EventService.softDelete(slug);

      logger.info("Event deleted successfully", {
        module: "event",
        action: "handler:deleteEventHandler",
        slug,
      });

      return c.json({ message: "Event deleted successfully" }, StatusCodes.HTTP_200_OK);
    } catch (err: any) {
      if (err instanceof HTTPException) {
        throw err;
      }

      if (err?.code === StatusCodes.EVENT_NOT_FOUND) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: err.message }),
        });
      }

      logger.error("Error deleting event in deleteEventHandler", {
        module: "event",
        action: "handler:deleteEventHandler",
        error: err,
      });
      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal Server Error" }),
      });
    }
  },
);
