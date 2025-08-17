import { Hono } from "hono";
import { stripeWebhookHandler } from "./handlers/stripe-webhook.handler";
import { stripeWebhookConnectHandler } from "./handlers/stripe-webhook-connect.handler";

const webhookRouter = new Hono();

webhookRouter.post("/stripe", ...stripeWebhookHandler);
webhookRouter.post("/stripe/connect", ...stripeWebhookConnectHandler);

export default webhookRouter;
