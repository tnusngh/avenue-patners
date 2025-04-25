import { type Context } from "hono";
import logger from "@/lib/logger";
import { type PostEventSchema } from "./event.schema";
import { generateSlug } from "@/lib";
import { v4 as uuid } from "uuid";
import {
  createEventService,
  getAllEventsService,
  getEventBySlugService,
} from "@/db/services/event.service";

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
      eventFlyer,
      refundPolicy,
      currency,
      country,
      isLive,
      isActive,
      isShowAttendee,
      isPublic,
    } = await c.req.json<PostEventSchema>();

    const organizerId = c.var.organizerId;

    // create a unique slug for the event
    const slug = generateSlug(eventName, uuid());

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
      isLive,
      isActive,
      isShowAttendee,
      isPublic,
      eventFlyer,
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
    /** NOTE: These filters will be changed later on based on who is requesting the events
     * for example, admin will see all events but organizer will only see public events
     */
    const events = await getAllEventsService({
      publicOnly: true,
      activeOnly: true,
      serialize: true,
    });

    return c.json({ message: "Events fetched successfully", payload: events }, 200);
  } catch (err) {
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

    return c.json({ message: "Event fetched successfully", payload: event }, 200);
  } catch (err) {
    return c.json({ error: "Internal Server Error" }, 500);
  }
}
