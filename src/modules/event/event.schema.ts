import { z } from "zod";

export const postEventSchema = z.object({
  eventName: z
    .string({ required_error: "Event name is required" })
    .min(1, { message: "Event name is required" }),
  eventType: z.enum(["in-person", "virtual"]),
  timezone: z.string({ required_error: "Timezone is required" }),
  startDate: z
    .string({ required_error: "Start date is required" })
    .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/, {
      message: "Start date must be in format: YYYY-MM-DDThh:mm:ss±hh:mm",
    }),
  endDate: z
    .string({ required_error: "End date is required" })
    .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/, {
      message: "End date must be in format: YYYY-MM-DDThh:mm:ss±hh:mm",
    }),
  openTime: z.string({ required_error: "Open time is required" }),
  category: z.string({ required_error: "Category is required" }),
  venueName: z.string({ required_error: "Venue name is required" }),
  venueAddress: z.string({ required_error: "Venue address is required" }),
  eventDescription: z.string(),
  eventFlyer: z.string(),
  refundPolicy: z.string(),
  currency: z.string({ required_error: "Currency is required" }),
  country: z.string({ required_error: "Country is required" }),
  isLive: z.boolean().default(false),
  isShowAttendee: z.boolean().default(true),
  isPublic: z.boolean().default(true),
  isActive: z.boolean().default(true),
});

export type PostEventSchema = z.infer<typeof postEventSchema>;
