import { Hono } from "hono";
import { postEventTicketIntentHandler } from "./handlers/post-event-ticket-intent.handler";

const ticketRoutes = new Hono();

ticketRoutes.post("/intent", ...postEventTicketIntentHandler);

export default ticketRoutes;
