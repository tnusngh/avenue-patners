import factory from "@/lib/factory";
import {
  customZValidator,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  getUserMiddleware,
} from "@/middlewares";
import { z } from "zod";
import { enforceSameOrganizer } from "@/middlewares/enforce-same-organizer.middleware";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";

const postOrganizerEventCheckinHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid(),
    }),
  ),
  enforceSameOrganizer("params", "organizerId"),
  customZValidator(
    "json",
    z.object({
      transactionId: z
        .string({ message: "Please enter transaction id" })
        .uuid("Please enter a valid transaction id"),
      tickets: z
        .object({
          id: z
            .string({ message: "Please enter a ticket id" })
            .uuid("Please entera a valid ticket id"),
          quantity: z.number({ message: "Please enter number of people checked in" }),
        })
        .array()
        .min(1, "Please select at least one ticket"),
    }),
  ),
  async (c) => {
    const { transactionId, tickets } = c.req.valid("json");
    const { organizerId } = c.req.valid("param");
    try {
      /**
       * 1. Check if the entered quantity is available for checkin
       * 2. Create a record in checkins table
       * 3. Update checkin status in transaction
       */
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error checking in customer", {
        module: "organizer",
        action: "handler:postOrganizerEventCheckin",
        error: err,
        organizerId: organizerId,
        transactionId: transactionId,
        tickets: tickets,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
