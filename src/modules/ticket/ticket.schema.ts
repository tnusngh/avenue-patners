import { z } from "zod";

export const ticketItemSchema = z.object({
  ticketId: z.string().uuid(),
  quantity: z.number().int().positive(),
  password: z.string().optional(),
});

export const postEventTicketIntentSchema = z.object({
  eventSlug: z.string(),
  tickets: z.array(ticketItemSchema).min(1),
  email: z.string().email().optional(),
  name: z.string().optional(),
  phoneNumber: z.string().optional(),
});

export const postEventTicketIntentPaymentBreakdownSchema = z.object({
  eventSlug: z.string(),
  tickets: z.array(ticketItemSchema).min(1),
});

export const postEventTicketVerifyPasswordSchema = z.object({
  ticketId: z
    .string({ required_error: "Please provide a ticket ID" })
    .uuid("Please provide a valid ticket ID"),
  password: z.string({
    required_error: "Please provide a password",
  }),
});
