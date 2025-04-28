import { Hono } from "hono";
import {
  deleteEventHandler,
  getAllEventsHandler,
  getEventBySlugHandler,
  postEventHandler,
  updateEventHandler,
} from "./event.controller";
import {
  authMiddleware,
  validateRequestMiddleware,
  checkOrganizerMiddleware,
  isOrganizerOnboardedMiddleware,
} from "@/middlewares";
import { postEventSchema, updateEventSchema } from "./event.schema";

const eventRouter = new Hono();

eventRouter.post(
  "/",
  authMiddleware,
  checkOrganizerMiddleware,
  isOrganizerOnboardedMiddleware,
  validateRequestMiddleware(postEventSchema),
  postEventHandler,
);

eventRouter.get("/", getAllEventsHandler);

eventRouter.get("/:slug", getEventBySlugHandler);

eventRouter.patch(
  "/:slug",
  authMiddleware,
  checkOrganizerMiddleware,
  validateRequestMiddleware(updateEventSchema),
  updateEventHandler,
);

eventRouter.delete("/:slug", authMiddleware, checkOrganizerMiddleware, deleteEventHandler);

export default eventRouter;
