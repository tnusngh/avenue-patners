import { Hono } from "hono";
import { postSimulatePaymentIntent } from "./handlers/post-simulate-payment-intent.handler";
import { postSimulatePayout } from "@/modules/payments/handlers/post-simulate-payout";
import { getStripeTerminalTokenHandler } from "./handlers/get-stripe-terminal-token.handler";

const paymentRoutes = new Hono();

// Payment simulation requires financial permissions
paymentRoutes.post("/intent/simulate", ...postSimulatePaymentIntent);

paymentRoutes.post("/payout/simulate", ...postSimulatePayout);

paymentRoutes.post("/terminal/token", ...getStripeTerminalTokenHandler);

export default paymentRoutes;
