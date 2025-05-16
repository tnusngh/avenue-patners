import logger from "@/lib/logger";
import { db } from "../connection";
import {
  type UserSavedEventsInsert,
  userSavedEventsTable,
} from "../schema/user/users_saved_events.db";

export namespace UserSavedEventsService {
  export async function create(payload: UserSavedEventsInsert) {
    try {
      const [savedEvent] = await db
        .insert(userSavedEventsTable)
        .values({
          eventId: payload.eventId,
          userId: payload.userId,
        })
        .returning();

      logger.audit("User saved event created", {
        module: "user",
        action: "service:create",
        userId: payload.userId,
        eventId: payload.eventId,
      });

      return savedEvent;
    } catch (err) {
      logger.error("Error saving user saved event", {
        module: "user",
        action: "service:create",
        err,
      });

      throw err;
    }
  }
}
