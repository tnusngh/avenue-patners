import { type Context } from "hono";
import logger from "@/lib/logger";
import { type UpdateEventSchema, type PostEventSchema } from "./event.schema";
import { generateSlug } from "@/lib";
import { v4 as uuid } from "uuid";
import {
  createEventService,
  getAllEventsService,
  getEventBySlugService,
  softDeleteEventService,
  updateEventService,
} from "@/db/services/event.service";
import ErrorCodes from "../../config/error-codes";
import S3 from "../../lib/s3";

/**
 * @description Creates a new event for an organizer
 *
 * @param c - The context object
 * @returns The response object
 */
export async function postEventHandler(c: Context) {
  try {
    const {
      eventName,
      eventType,
      timezone,
      startDate,
      endDate,
      openTime,
      category,
      venueName,
      venueAddress,
      eventDescription,
      refundPolicy,
      currency,
      country,
      isLive,
      isActive,
      isShowAttendee,
      isPublic,
      eventFlyer,
    } = await c.req.parseBody<PostEventSchema>();

    const organizerId = c.var.organizerId;

    // create a unique slug for the event
    const slug = generateSlug(eventName, uuid());
    let eventFlyerUrl: string = "";

    // upload flyer to s3
    if (eventFlyer && eventFlyer instanceof File) {
      const s3 = new S3();

      const { fileUrl } = await s3.uploadFile(eventFlyer);
      eventFlyerUrl = fileUrl;
    }

    await createEventService({
      eventName,
      eventType,
      timezone,
      startDate: new Date(startDate),
      endDate: new Date(endDate),
      openTime,
      category,
      venueAddress,
      venueName,
      eventDescription,
      eventSlug: slug,
      country,
      currency,
      refundPolicy,
      organizerId,
      eventFlyer: eventFlyerUrl,
      isLive: Boolean(isLive),
      isActive: Boolean(isActive),
      isShowAttendee: Boolean(isShowAttendee),
      isPublic: Boolean(isPublic),
      createdAt: new Date(),
    });

    return c.json({ message: "Event created successfully" }, 201);
  } catch (err) {
    logger.error("Error creating event in postEventHandler", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
}

/**
 * @description Get all events
 *
 * @param c - The context object
 * @returns The response object
 */
export async function getAllEventsHandler(c: Context) {
  try {
    const { page, limit, searchQuery } = c.req.query();

    /** NOTE: These filters will be changed later on based on who is requesting the events
     * for example, admin will see all events but organizer will only see public events
     */
    const events = await getAllEventsService({
      publicOnly: true,
      activeOnly: true,
      serialize: true,
      page: page ? parseInt(page) : undefined,
      limit: limit ? parseInt(limit) : undefined,
      searchQuery: searchQuery ? searchQuery : undefined,
    });

    return c.json(
      {
        message: "Events fetched successfully",
        payload: events.events,
        meta: {
          totalPages: events.totalPages,
          nextPage: page
            ? parseInt(page) + 1 <= events.totalPages
              ? parseInt(page) + 1
              : undefined
            : undefined,
          previousPage: page
            ? parseInt(page) - 1 >= 0
              ? parseInt(page) - 1
              : undefined
            : undefined,
        },
      },
      200,
    );
  } catch (err) {
    logger.error("Error fetching all events in getAllEventsHandler", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
}

/**
 * @description Get an event by slug
 *
 * @param c - The context object
 * @returns The response object
 */
export async function getEventBySlugHandler(c: Context) {
  try {
    const slug = c.req.param("slug");

    const event = await getEventBySlugService(slug, {
      serialize: true,
      withOrganizer: true,
    });

    if (!event) {
      return c.json({ message: "Event not found" }, 404);
    }

    return c.json({ message: "Event fetched successfully", payload: event }, 200);
  } catch (err) {
    logger.error("Error fetching event by slug in getEventBySlugHandler", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
}

/**
 * @description Update an event
 *
 * @param c - The context object
 * @returns The response object
 */
export async function updateEventHandler(c: Context) {
  try {
    const slug = c.req.param("slug");
    const {
      eventName,
      eventType,
      timezone,
      startDate,
      endDate,
      category,
      country,
      currency,
      eventDescription,
      isActive,
      isLive,
      isPublic,
      isShowAttendee,
      openTime,
      refundPolicy,
      venueAddress,
      venueName,
      eventFlyer,
      eventSlug,
    } = await c.req.parseBody<UpdateEventSchema>();

    let eventFlyerUrl: string = "";

    // upload flyer to s3
    if (eventFlyer && eventFlyer instanceof File) {
      const s3 = new S3();

      const { fileUrl } = await s3.uploadFile(eventFlyer);
      eventFlyerUrl = fileUrl;
    }

    await updateEventService(slug, {
      eventName,
      eventType,
      timezone,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
      category,
      country,
      currency,
      eventDescription,
      isLive: Boolean(isLive),
      isActive: Boolean(isActive),
      isShowAttendee: Boolean(isShowAttendee),
      isPublic: Boolean(isPublic),
      openTime,
      refundPolicy,
      eventSlug,
      venueAddress,
      venueName,
      updatedAt: new Date(),
      // only update flyer if new one is uploaded
      ...(eventFlyerUrl && {
        eventFlyer: eventFlyerUrl,
      }),
    });

    return c.json({ message: "Event updated successfully" }, 200);
  } catch (err: any) {
    if (err?.code === ErrorCodes.EVENT_NOT_FOUND) {
      return c.json({ message: err.message }, 404);
    }

    logger.error("Error updating event in updateEventHandler", err);
    return c.json({ message: "Internal Server Error" }, 500);
  }
}

/**
 * @description Delete an event
 *
 * @param c - The context object
 * @returns The response object
 */
export async function deleteEventHandler(c: Context) {
  try {
    const slug = c.req.param("slug");

    await softDeleteEventService(slug);

    return c.json({ message: "Event deleted successfully" }, 200);
  } catch (err: any) {
    if (err?.code === ErrorCodes.EVENT_NOT_FOUND) {
      return c.json({ message: err.message }, 404);
    }

    logger.error("Error deleting event in deleteEventHandler", err);
    return c.json({ message: "Internal Server Error" }, 500);
  }
}
