import { z } from "zod";
import { TicketTransactionPaymentMethod } from "../../db/schema";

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
  timezone: z.string().optional(),
});

export const postEventTicketIntentPaymentBreakdownSchema = z.object({
  eventSlug: z.string(),
  tickets: z.array(ticketItemSchema).min(1),
  promoCode: z.string().optional(),
  paymentMethod: z
    .nativeEnum(TicketTransactionPaymentMethod, {
      message: "Valid payment methods are: comp, cash, card, tap_to_pay",
    })
    .optional()
    .default(TicketTransactionPaymentMethod.CARD),
});

export const postEventTicketVerifyPasswordSchema = z.object({
  ticketId: z
    .string({ required_error: "Please provide a ticket ID" })
    .uuid("Please provide a valid ticket ID"),
  password: z.string({
    required_error: "Please provide a password",
  }),
});
