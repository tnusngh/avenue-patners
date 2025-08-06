import { z } from "zod";

export const ticketItemSchema = z.object({
  ticketId: z.string().uuid(),
  quantity: z.number().int().positive(),
  password: z.string().optional(),
});

export const postEventTicketIntentSchema = z.object({
  eventSlug: z.string(),
  cartId: z.string().uuid({ message: "Cart ID is required and must be a valid UUID" }),
  email: z.string({ required_error: "Please enter email" }).email(),
  firstName: z.string({ required_error: "Please enter first name" }),
  lastName: z.string().optional(),
  promoCode: z.string().optional(),
  passwords: z.record(z.string().uuid(), z.string()).optional(), // Map of ticketId -> password
  trackingLink: z.string().optional(),
});

export const postEventTicketIntentPaymentBreakdownSchema = z.object({
  eventSlug: z.string(),
  tickets: z.array(ticketItemSchema).min(1),
  promoCode: z.string().optional(),
});

export const postEventTicketVerifyPasswordSchema = z.object({
  ticketId: z
    .string({ required_error: "Please provide a ticket ID" })
    .uuid("Please provide a valid ticket ID"),
  password: z.string({
    required_error: "Please provide a password",
  }),
});
