import type { Context } from "hono";
import type { Stripe } from "stripe";

export interface WebhookContext extends Context {
  get: (key: "stripeEvent") => Stripe.Event;
  set: (key: "stripeEvent", value: Stripe.Event) => void;
}
