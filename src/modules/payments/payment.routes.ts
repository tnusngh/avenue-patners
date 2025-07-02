import { Hono } from "hono";
import { postSimulatePaymentIntent } from "./handlers/post-simulate-payment-intent.handler";
import { postSimulatePayout } from "@/modules/payments/handlers/post-simulate-payout";
import { enforcePermissionMiddleware } from "@/middlewares/enforce-permission.middleware";

const paymentRoutes = new Hono();

// Payment simulation requires financial permissions
paymentRoutes.post(
  "/intent/simulate", 
  enforcePermissionMiddleware("payments.simulate", {
    getOrganizerId: (c) => c.req.query("organizerId") || "system",
  }),
  ...postSimulatePaymentIntent
);

paymentRoutes.post(
  "/payout/simulate", 
  enforcePermissionMiddleware("payments.payouts", {
    getOrganizerId: (c) => c.req.query("organizerId") || "system",
  }),
  ...postSimulatePayout
);

export default paymentRoutes;
