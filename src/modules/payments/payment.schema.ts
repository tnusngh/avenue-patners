import { z } from "zod";

export const postSimulatePaymentIntentSchema = z.object({
  stripeIntentId: z.string(),
});

export const postSimulatePayoutSchema = z.object({
  amount: z.number(),
  organizerId: z.string(),
});
