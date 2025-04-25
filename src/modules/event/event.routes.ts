import { Hono } from "hono";
import { postEventHandler } from "./event.controller";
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

export default eventRouter;
