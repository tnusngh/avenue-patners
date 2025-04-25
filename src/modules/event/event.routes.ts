import { Hono } from "hono";
import { getAllEventsHandler, postEventHandler } from "./event.controller";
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

export default eventRouter;
