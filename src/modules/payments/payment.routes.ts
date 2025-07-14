import { Hono } from "hono";
import { postSimulatePaymentIntent } from "./handlers/post-simulate-payment-intent.handler";
import { postSimulatePayout } from "@/modules/payments/handlers/post-simulate-payout";

const paymentRoutes = new Hono();

// Payment simulation requires financial permissions
paymentRoutes.post("/intent/simulate", ...postSimulatePaymentIntent);

paymentRoutes.post("/payout/simulate", ...postSimulatePayout);

export default paymentRoutes;
