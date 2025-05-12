import { Hono } from "hono";
import { postSimulatePaymentIntent } from "./handlers/post-simulate-payment-intent.handler";

const paymentRoutes = new Hono();

paymentRoutes.post("/intent/simulate", ...postSimulatePaymentIntent);

export default paymentRoutes;
