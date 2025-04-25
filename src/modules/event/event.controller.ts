import { type Context } from "hono";
import logger from "@/lib/logger";
import { type PostEventSchema } from "./event.schema";
import { generateSlug } from "@/lib";
import { v4 as uuid } from "uuid";
import { createEventService } from "../../db/services/event.service";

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
