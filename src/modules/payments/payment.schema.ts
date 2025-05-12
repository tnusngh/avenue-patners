import { z } from "zod";

export const postSimulatePaymentIntentSchema = z.object({
  stripeIntentId: z.string(),
});
