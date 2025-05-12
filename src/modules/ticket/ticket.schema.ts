import { z } from "zod";

export const postEventTicketIntentSchema = z.object({
  eventSlug: z.string().min(1, "Invalid event slug"),
  ticketId: z.string().uuid("Invalid ticket id"),
  quantity: z
    .number({ required_error: "Quantity is required" })
    .int()
    .min(1, "Quantity must be greater than 0"),
  password: z.string().optional(),
});
