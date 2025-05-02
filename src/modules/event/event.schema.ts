import { z } from "zod";
import { EventType } from "@/db/schema/event/events.db";
import { dateRegex } from "@/config/constants";

export const postEventSchema = z.object({
  eventName: z
    .string({ required_error: "Event name is required" })
    .min(1, { message: "Event name is required" }),
  eventType: z.nativeEnum(EventType, { required_error: "Event type is required" }),
  timezone: z.string({ required_error: "Timezone is required" }),
  startDate: z.string({ required_error: "Start date is required" }).regex(dateRegex, {
    message: "Start date must be in format: YYYY-MM-DDThh:mm:ss±hh:mm",
  }),
  endDate: z.string({ required_error: "End date is required" }).regex(dateRegex, {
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
  isLive: z.boolean().default(false),
  isShowAttendee: z.boolean().default(true),
  isPublic: z.boolean().default(true),
  isActive: z.boolean().default(true),
  eventFlyer: z.string({ required_error: "Event flyer is required" }),
  eventSlug: z.string({ required_error: "Event slug is required" }),

  lineUps: z
    .object({
      artistName: z.string({ required_error: "please enter artist name" }),
      artistSocial: z.string({ required_error: "Please enter artist social" }),
      artistFlyer: z.string(),
      performanceOrder: z.number({ required_error: "Please enter performance order" }),
    })
    .array()
    .optional(),

  tickets: z
    .object({
      name: z.string({ required_error: "Ticket name is required" }),
      description: z.string().optional(),
      quantity: z
        .number({ required_error: "Ticket quantity is required" })
        .min(1, "Ticket quantity must be greater than 0"),
      price: z
        .number({ required_error: "Ticket price is required" })
        .min(1, "Ticket price must be greater than 0"),
      startDate: z.string({ required_error: "Ticket start date is required" }).regex(dateRegex, {
        message: "Start date must be in format: YYYY-MM-DDThh:mm:ss±hh:mm",
      }),
      endDate: z.string({ required_error: "Ticket end date is required" }).regex(dateRegex, {
        message: "End date must be in format: YYYY-MM-DDThh:mm:ss±hh:mm",
      }),
      minPurchasePower: z
        .number({ required_error: "Ticket min purchase power is required" })
        .min(1, "Ticket min purchase power must be greater than 0"),
      maxPurchasePower: z
        .number({ required_error: "Ticket max purchase power is required" })
        .min(1, "Ticket max purchase power must be greater than 0"),
      isActive: z.boolean().default(true),
    })
    .array(),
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
  isLive: z.boolean().optional(),
  isShowAttendee: z.boolean().optional(),
  isPublic: z.boolean().optional(),
  isActive: z.boolean().optional(),
  eventFlyer: z.string().optional(),

  lineUps: z
    .object({
      artistName: z.string({ required_error: "please enter artist name" }).optional(),
      artistSocial: z.string({ required_error: "Please enter artist social" }).optional(),
      artistFlyer: z.string().optional(),
      performanceOrder: z.number({ required_error: "Please enter performance order" }).optional(),
    })
    .array()
    .optional(),

  tickets: z
    .object({
      name: z.string().optional(),
      description: z.string().optional(),
      quantity: z
        .number({ required_error: "Ticket quantity is required" })
        .min(1, "Ticket quantity must be greater than 0")
        .optional(),
      price: z
        .number({ required_error: "Ticket price is required" })
        .min(1, "Ticket price must be greater than 0")
        .optional(),
      startDate: z
        .string()
        .regex(dateRegex, {
          message: "Start date must be in format: YYYY-MM-DDThh:mm:ss±hh:mm",
        })
        .optional(),
      endDate: z
        .string()
        .regex(dateRegex, {
          message: "End date must be in format: YYYY-MM-DDThh:mm:ss±hh:mm",
        })
        .optional(),
      minPurchasePower: z
        .number({ required_error: "Ticket min purchase power is required" })
        .min(1, "Ticket min purchase power must be greater than 0")
        .optional(),
      maxPurchasePower: z
        .number({ required_error: "Ticket max purchase power is required" })
        .min(1, "Ticket max purchase power must be greater than 0")
        .optional(),
      isActive: z.boolean().default(true).optional(),
    })
    .array()
    .optional(),
});

export type UpdateEventSchema = z.infer<typeof updateEventSchema>;

export const getEventSlugAvailabilitySchema = z.object({
  slug: z.string({ required_error: "Event slug is required" }),
});

export type GetEventSlugAvailabilitySchema = z.infer<typeof getEventSlugAvailabilitySchema>;
