import { Hono } from "hono";
import { postEventTicketIntentHandler } from "./handlers/post-event-ticket-intent.handler";
import { postEventTicketVerifyPasswordHandler } from "@/modules/ticket/handlers/post-event-ticket-verify-password.handler";
import { postEventTicketIntentPaymentBreakdown } from "@/modules/ticket/handlers/post-event-ticket-intent-payment-breakdown";
import { deleteEventTicketHandler } from "./handlers/delete-event-ticket.handler";
import { updateEventTicketActiveStateHandler } from "./handlers/update-event-ticket-active-state.handle";
import { postEventTicketQRCheckinHandler } from "./handlers/post-event-ticket-qr-checkin.handler";
import { postEventTicketQRUndoCheckinHandler } from "./handlers/post-event-ticket-qr-undo-checkin.handler";
import { updateEventTicketVisibilityHandler } from "./handlers/update-event-ticket-visibility.handler";
import { getTodayTicketsHandler } from "./handlers/get-today-tickets.handler";

const ticketRoutes = new Hono();

// Public ticket routes - for customers purchasing tickets
ticketRoutes.post("/intent", ...postEventTicketIntentHandler);
ticketRoutes.post("/intent/payment-breakdown", ...postEventTicketIntentPaymentBreakdown);
ticketRoutes.post("/verify-password", ...postEventTicketVerifyPasswordHandler);
ticketRoutes.post("/delete", ...deleteEventTicketHandler);
ticketRoutes.post("/update-active-state", ...updateEventTicketActiveStateHandler);
ticketRoutes.post("/checkin", ...postEventTicketQRCheckinHandler);
ticketRoutes.post("/undo-checkin", ...postEventTicketQRUndoCheckinHandler);
ticketRoutes.patch("/update-visibility", ...updateEventTicketVisibilityHandler);
ticketRoutes.get("/today", ...getTodayTicketsHandler);

export default ticketRoutes;
