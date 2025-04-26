import { Hono } from "hono";
import {
  getAllEventsHandler,
  getEventBySlugHandler,
  postEventHandler,
  updateEventHandler,
} from "./event.controller";
import { authMiddleware, validateRequestMiddleware, checkOrganizerMiddleware } from "@/middlewares";
import { postEventSchema } from "./event.schema";

const eventRouter = new Hono();

eventRouter.post(
  "/",
  authMiddleware,
  checkOrganizerMiddleware,
  validateRequestMiddleware(postEventSchema),
  postEventHandler,
);

eventRouter.get("/", getAllEventsHandler);

eventRouter.get("/:slug", getEventBySlugHandler);

eventRouter.patch("/:slug", authMiddleware, checkOrganizerMiddleware, updateEventHandler);

export default eventRouter;
