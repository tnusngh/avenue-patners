import { z } from "zod";
import { EventType } from "@/db/schema/event/events.db";

export const postEventSchema = z.object({
  eventName: z
    .string({ required_error: "Event name is required" })
    .min(1, { message: "Event name is required" }),
  eventType: z.nativeEnum(EventType, { required_error: "Event type is required" }),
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
  refundPolicy: z.string(),
  currency: z.string({ required_error: "Currency is required" }),
  country: z.string({ required_error: "Country is required" }),
  isLive: z.string().default("false"),
  isShowAttendee: z.string().default("true"),
  isPublic: z.string().default("true"),
  isActive: z.string().default("true"),
  eventFlyer: z.instanceof(File).optional(),
});

export type PostEventSchema = z.infer<typeof postEventSchema>;

export const updateEventSchema = z.object({
  eventName: z.string().min(1, { message: "Event name is required" }).optional(),
  eventType: z.nativeEnum(EventType, { required_error: "Event type is required" }).optional(),
  timezone: z.string().optional(),
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/, {
      message: "Start date must be in format: YYYY-MM-DDThh:mm:ss±hh:mm",
    })
    .optional(),
  endDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/, {
      message: "End date must be in format: YYYY-MM-DDThh:mm:ss±hh:mm",
    })
    .optional(),
  eventSlug: z.string().optional(),
  openTime: z.string().optional(),
  category: z.string().optional(),
  venueName: z.string().optional(),
  venueAddress: z.string().optional(),
  eventDescription: z.string().optional(),
  refundPolicy: z.string().optional(),
  currency: z.string().optional(),
  country: z.string().optional(),
  isLive: z.string().optional(),
  isShowAttendee: z.string().optional(),
  isPublic: z.string().optional(),
  isActive: z.string().optional(),
  eventFlyer: z.instanceof(File).optional(),
});

export type UpdateEventSchema = z.infer<typeof updateEventSchema>;
