import factory from "@/lib/factory";
import { customZValidator, enforceAuthMiddleware, getUserMiddleware } from "@/middlewares";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { OrganizerService } from "@/db/services/organizer.service";

export const getOrganizerSlugAvailability = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  customZValidator(
    "query",
    z.object({
      slug: z.string({ required_error: "Please provide slug to verify" }),
    }),
  ),
  async (c) => {
    const { slug } = c.req.valid("query");
    try {
      const organizer = await OrganizerService.getBySlug(slug);

      if (organizer) {
        throw new HTTPException(StatusCodes.HTTP_409_CONFLICT, {
          res: c.json({
            message: "Organizer slug is not available",
          }),
        });
      }

      return c.json({
        message: "Event slug is available",
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error checking organizer slug availability", {
        module: "organizer",
        action: "handler:getOrganizerSlugAvailability",
        slug,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
