import { EventService } from "@/db/services/event.service";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares/validate-request.middleware";
import { getEventSlugAvailabilitySchema } from "../event.schema";
import logger from "@/lib/logger";

/**
 * @description Get the availability of an event slug and suggest a new slug if it's not available
 * @param c - The context object
 * @returns The event slug availability
 */
export const getEventSlugAvailability = factory.createHandlers(
  customZValidator("query", getEventSlugAvailabilitySchema),
  async (c) => {
    try {
      const { slug, id } = c.req.valid("query");

      const event = await EventService.getBySlug(slug);

      if (event) {
        // Find the next available number for the slug
        let nextNumber = 1;
        let suggestedSlug = `${slug}-${nextNumber}`;

        // Keep incrementing until we find an available slug
        while (await EventService.getBySlug(suggestedSlug)) {
          nextNumber++;
          suggestedSlug = `${slug}-${nextNumber}`;
        }

        // if event id is the same as id in a query, then don't throw any error
        if (event.id === id) {
          return c.json(
            {
              message: "Event slug is available",
              payload: { isEventExists: false },
            },
            StatusCodes.HTTP_200_OK,
          );
        }

        throw new HTTPException(StatusCodes.HTTP_409_CONFLICT, {
          res: c.json(
            {
              message: "Event slug is not available",
              payload: { isEventExists: true, suggestedSlug },
            },
            StatusCodes.HTTP_409_CONFLICT,
          ),
        });
      }
      return c.json(
        { message: "Event slug is available", payload: { isEventExists: false } },
        StatusCodes.HTTP_200_OK,
      );
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error getting event slug availability", {
        module: "event",
        action: "handler:getEventSlugAvailability",
        error: err,
      });
      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
