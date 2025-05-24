import { Hono } from "hono";
import { postEventTicketIntentHandler } from "./handlers/post-event-ticket-intent.handler";
import { postEventTicketVerifyPasswordHandler } from "@/modules/ticket/handlers/post-event-ticket-verify-password.handler";

const ticketRoutes = new Hono();

ticketRoutes.post("/intent", ...postEventTicketIntentHandler);
ticketRoutes.post("/verify-password", ...postEventTicketVerifyPasswordHandler);

export default ticketRoutes;
