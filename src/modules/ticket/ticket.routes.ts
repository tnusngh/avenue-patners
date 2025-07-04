import { Hono } from "hono";
import { postEventTicketIntentHandler } from "./handlers/post-event-ticket-intent.handler";
import { postEventTicketVerifyPasswordHandler } from "@/modules/ticket/handlers/post-event-ticket-verify-password.handler";
import { postEventTicketIntentPaymentBreakdown } from "@/modules/ticket/handlers/post-event-ticket-intent-payment-breakdown";

const ticketRoutes = new Hono();

// Public ticket routes - for customers purchasing tickets
ticketRoutes.post("/intent", ...postEventTicketIntentHandler);
ticketRoutes.post("/intent/payment-breakdown", ...postEventTicketIntentPaymentBreakdown);
ticketRoutes.post("/verify-password", ...postEventTicketVerifyPasswordHandler);
// ticketRoutes.post("/update-event-tickets", ) // TODO: Add handler if needed

export default ticketRoutes;
