import { HTTPException } from "hono/http-exception";
import { UserRole } from "../../../db/schema";
import factory from "../../../lib/factory";
import { enforceUserRoleMiddleware } from "../../../middlewares/enforce-user-role.middleware";
import logger from "../../../lib/logger";
import StatusCodes from "../../../config/status-codes";
import { EventService } from "../../../db/services/event.service";
import { EventCheckinService } from "../../../db/services/event-checkin.service";

export const getCalculateEventCheckinsHandler = factory.createHandlers(
  enforceUserRoleMiddleware([UserRole.SUPER_ADMIN]),
  async (c) => {
    try {
      logger.info("Starting event check-ins recalculation", {
        module: "admin",
        action: "getCalculateEventCheckinsHandler",
      });

      // Get all events - we'll need to get them individually to access stats
      const events = await EventService.getAll({
        liveOnly: false,
        publicOnly: false,
        activeOnly: false,
        serialize: false,
        withDrafts: true,
      });

      const results = {
        totalEvents: events.events.length,
        processedEvents: 0,
        updatedEvents: 0,
        errors: [] as Array<{ eventId: string; error: string }>,
      };

      // Process each event
      for (const event of events.events) {
        try {
          logger.info(`Processing event: ${event.id} - ${event.name}`, {
            module: "admin",
            action: "getCalculateEventCheckinsHandler",
            eventId: event.id,
          });

          // Get event with stats
          const eventWithStats = await EventService.getById(event.id, {
            serialize: false,
          });

          if (!eventWithStats) {
            logger.warn(`Event not found: ${event.id}`, {
              module: "admin",
              action: "getCalculateEventCheckinsHandler",
              eventId: event.id,
            });
            continue;
          }

          // Get all check-ins for this event
          const eventCheckins = await EventCheckinService.getAllByEventId(event.id, {
            withItems: true,
          });

          // Calculate total check-ins from check-in records
          const totalCheckedIn = eventCheckins.reduce((sum, checkin) => {
            return sum + checkin.checkinQuantity;
          }, 0);

          // Get current stats or initialize empty object
          const currentStats = eventWithStats.stats || {};

          // Update the event with recalculated check-in count
          await EventService.updateById(event.id, {
            stats: {
              ...currentStats,
              totalCheckedIn: totalCheckedIn,
            },
          });

          results.processedEvents++;
          results.updatedEvents++;

          logger.info(`Updated event ${event.id} with ${totalCheckedIn} total check-ins`, {
            module: "admin",
            action: "getCalculateEventCheckinsHandler",
            eventId: event.id,
            totalCheckedIn,
          });
        } catch (eventError) {
          logger.error(`Error processing event ${event.id}`, {
            module: "admin",
            action: "getCalculateEventCheckinsHandler",
            eventId: event.id,
            error: eventError,
          });

          results.errors.push({
            eventId: event.id,
            error: eventError instanceof Error ? eventError.message : "Unknown error",
          });
        }
      }

      logger.info("Event check-ins recalculation completed", {
        module: "admin",
        action: "getCalculateEventCheckinsHandler",
        results,
      });

      return c.json({
        message: "Event check-ins recalculation completed",
        results,
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error calculating event checkins", {
        module: "admin",
        action: "getCalculateEventCheckinsHandler",
        error: err,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
