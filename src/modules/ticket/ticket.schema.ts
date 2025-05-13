import { z } from "zod";

export const postEventTicketIntentSchema = z.object({
  eventSlug: z.string().min(1, "Invalid event slug"),
  ticketId: z.string().uuid("Invalid ticket id"),
  quantity: z
    .number({ required_error: "Quantity is required" })
    .int()
    .min(1, "Quantity must be greater than 0"),
  password: z.string().optional(),
  name: z.string({ message: "Please enter a valid name" }).min(1, "Name is required"),
  email: z.string().email("Please enter a valid email").min(1, "Email is required"),
  phoneNumber: z.string({ required_error: "Please enter a phone number" }),
});
