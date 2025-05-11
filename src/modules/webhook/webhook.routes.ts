import { Hono } from "hono";
import { stripeWebhookHandler } from "./handlers/stripe-webhook.handler";

const webhookRouter = new Hono();

webhookRouter.post("/stripe", ...stripeWebhookHandler);

export default webhookRouter;
