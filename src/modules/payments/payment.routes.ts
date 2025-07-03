import { Hono } from "hono";
import { postSimulatePaymentIntent } from "./handlers/post-simulate-payment-intent.handler";
import { postSimulatePayout } from "@/modules/payments/handlers/post-simulate-payout";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";

const paymentRoutes = new Hono();

// Payment simulation requires financial permissions
paymentRoutes.post(
  "/intent/simulate",
  PermissionGuards.custom("payments.simulate"),
  ...postSimulatePaymentIntent,
);

paymentRoutes.post("/payout/simulate", PermissionGuards.payments.payouts(), ...postSimulatePayout);

export default paymentRoutes;
