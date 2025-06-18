import { z } from "zod";
import { EventType } from "@/db/schema/event/events.db";
import { Timezones } from "@/constants/timezones-enum";
import { EventAttachmentType } from "../../db/schema/event/event_attachments.db";
import { REGEX_PATTERNS } from "@/constants/regex-patterns";

export const postEventSchema = z
  .object({
    organizerId: z.string().uuid("Please enter a valid organizer"),
    eventName: z
      .string({ required_error: "Event name is required" })
      .min(1, { message: "Event name is required" })
      .max(100, { message: "Event name must be less than 100 characters" })
      .trim(),
    eventType: z.nativeEnum(EventType, { required_error: "Event type is required" }),
    timezone: z.nativeEnum(Timezones, {
      required_error: "Timezone is required",
      message: "Please select a valid timezone",
    }),
    startDate: z
      .string({ required_error: "Start date is required" })
      .datetime({ message: "Date must be in ISO format" })
      .transform((date) => new Date(date)),
    endDate: z
      .string({ required_error: "End date is required" })
      .datetime({ message: "Date must be in ISO format" })
      .transform((date) => new Date(date)),
    openTime: z
      .string({ required_error: "Open time is required" })
      .regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, "Time must be in HH:mm format"),
    categoryId: z
      .string({ required_error: "categoryId is required" })
      .uuid("Please enter a valid category"),
    venueName: z.string({ required_error: "Venue name is required" }).min(1).max(100).trim(),
    venueAddress: z.string({ required_error: "Venue address is required" }).min(1).max(200).trim(),
    eventDescription: z
      .string()
      .max(2000, { message: "Description must be less than 2000 characters" })
      .trim()
      .optional(),
    refundPolicy: z
      .string()
      .max(1000, { message: "Refund policy must be less than 1000 characters" })
      .trim(),
    currency: z
      .string({ required_error: "Currency is required" })
      .length(3, { message: "Currency must be a 3-letter code" })
      .toUpperCase(),
    country: z
      .string({ required_error: "Country is required" })
      .uuid("Please enter a valid country"),
    isDiscoverable: z.boolean().default(false),
    isShowAttendee: z.boolean().default(true),
    isPublic: z.boolean().default(true),
    isActive: z.boolean().default(true),
    eventFlyer: z
      .string({ required_error: "Event flyer is required" })
      .regex(REGEX_PATTERNS.ASSET_URL, "Please enter a valid url"),
    eventSlug: z
      .string({ required_error: "Event slug is required" })
      .regex(
        REGEX_PATTERNS.SLUG,
        "Invalid slug format. Use only lowercase letters, numbers, and hyphens",
      )
      .min(3, { message: "Slug must be at least 3 characters" })
      .max(50, { message: "Slug must be less than 50 characters" }),
    latitude: z.string().optional(),
    longitude: z.string().optional(),

    lineUps: z
      .object({
        artistName: z.string({ required_error: "please enter artist name" }).min(1).max(100).trim(),
        artistSocial: z.string({ required_error: "Please enter artist social" }).trim(),
        artistFlyer: z
          .string()
          .regex(REGEX_PATTERNS.ASSET_URL, "Please enter a valid url")
          .optional(),
        performanceOrder: z
          .number({ required_error: "Please enter performance order" })
          .int()
          .min(1),
      })
      .array()
      .optional(),

    tickets: z
      .object({
        name: z.string({ required_error: "Ticket name is required" }).min(1).max(100).trim(),
        description: z.string().max(500).trim().optional(),
        quantity: z
          .number({ required_error: "Ticket quantity is required" })
          .int()
          .min(1, "Ticket quantity must be greater than 0")
          .max(1000000, "Ticket quantity must be less than 1,000,000"),
        price: z
          .number({ required_error: "Ticket price is required" })
          .min(0.01, "Ticket price must be greater than 0")
          .max(1000000, "Ticket price must be less than 1,000,000"),
        startDate: z
          .string({ required_error: "Ticket start date is required" })
          .datetime({ message: "Date must be in ISO format" })
          .transform((date) => new Date(date)),
        endDate: z
          .string({ required_error: "Ticket end date is required" })
          .datetime({ message: "Date must be in ISO format" })
          .transform((date) => new Date(date)),
        minPurchasePower: z
          .number({ required_error: "Ticket min purchase power is required" })
          .int()
          .min(1, "Ticket min purchase power must be greater than 0")
          .max(100, "Ticket min purchase power must be less than 100"),
        maxPurchasePower: z
          .number({ required_error: "Ticket max purchase power is required" })
          .int()
          .min(1, "Ticket max purchase power must be greater than 0")
          .max(100, "Ticket max purchase power must be less than 100"),
        isActive: z.boolean().default(true),
        password: z
          .string()
          .min(6, "Password must be at least 6 characters")
          .max(50, "Password must be less than 50 characters")
          .optional(),
      })
      .refine((tic) => tic.endDate > tic.startDate, {
        message: "End date should be after start date",
        path: ["endDate"],
      })
      .refine((tic) => tic.maxPurchasePower >= tic.minPurchasePower, {
        message: "Max purchase power must be greater than or equal to min purchase power",
        path: ["maxPurchasePower"],
      })
      .array(),

    attachments: z
      .object({
        attachmentType: z.nativeEnum(EventAttachmentType, {
          required_error: "Attachment type is required",
          invalid_type_error: "Invalid attachment type",
        }),
        attachmentUrl: z
          .string({ required_error: "Attachment URL is required" })
          .regex(REGEX_PATTERNS.ASSET_URL, "Please enter a valid url"),
      })
      .array()
      .optional(),
  })
  .refine((ev) => ev.endDate > ev.startDate, {
    message: "End date should be after start date",
    path: ["endDate"],
  });

export const updateEventSchema = z
  .object({
    eventName: z
      .string()
      .min(1, { message: "Event name is required" })
      .max(100, { message: "Event name must be less than 100 characters" })
      .trim()
      .optional(),
    eventType: z.nativeEnum(EventType, { required_error: "Event type is required" }).optional(),
    timezone: z.nativeEnum(Timezones, { message: "Please select the valid timezone" }).optional(),
    startDate: z
      .string()
      .datetime({ message: "Date must be in ISO format" })
      .transform((date) => new Date(date))
      .optional(),
    endDate: z
      .string()
      .datetime({ message: "Date must be in ISO format" })
      .transform((date) => new Date(date))
      .optional(),
    eventSlug: z
      .string()
      .regex(
        REGEX_PATTERNS.SLUG,
        "Invalid slug format. Use only lowercase letters, numbers, and hyphens",
      )
      .min(3, { message: "Slug must be at least 3 characters" })
      .max(50, { message: "Slug must be less than 50 characters" })
      .optional(),
    openTime: z
      .string()
      .regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, "Time must be in HH:mm format")
      .optional(),
    categoryId: z.string().uuid("Please enter a valid category").optional(),
    venueName: z.string().min(1).max(100).trim().optional(),
    venueAddress: z.string().min(1).max(200).trim().optional(),
    eventDescription: z
      .string()
      .max(2000, { message: "Description must be less than 2000 characters" })
      .trim()
      .optional(),
    refundPolicy: z
      .string()
      .max(1000, { message: "Refund policy must be less than 1000 characters" })
      .trim()
      .optional(),
    currency: z
      .string()
      .length(3, { message: "Currency must be a 3-letter code" })
      .toUpperCase()
      .optional(),
    country: z
      .string()
      .length(3, { message: "Country must be a 3-letter code" })
      .toUpperCase()
      .optional(),
    isDiscoverable: z.boolean().optional(),
    isShowAttendee: z.boolean().optional(),
    isPublic: z.boolean().optional(),
    isActive: z.boolean().optional(),
    eventFlyer: z.string().regex(REGEX_PATTERNS.ASSET_URL, "Please enter a valid url").optional(),
    latitude: z.string().optional(),
    longitude: z.string().optional(),

    lineUps: z
      .object({
        id: z.string().uuid("Please enter a valid line up").optional(),
        artistName: z
          .string({ required_error: "please enter artist name" })
          .min(1)
          .max(100)
          .trim()
          .optional(),
        artistSocial: z.string({ required_error: "Please enter artist social" }).trim().optional(),
        artistFlyer: z
          .string()
          .regex(REGEX_PATTERNS.ASSET_URL, "Please enter a valid url")
          .optional(),
        performanceOrder: z
          .number({ required_error: "Please enter performance order" })
          .int()
          .min(1)
          .optional(),
      })
      .array()
      .optional(),

    tickets: z
      .object({
        name: z.string().min(1).max(100).trim().optional(),
        description: z.string().max(500).trim().optional(),
        id: z.string().uuid("Please enter a valid ticket").optional(),
        quantity: z
          .number()
          .int()
          .min(1, "Ticket quantity must be greater than 0")
          .max(1000000, "Ticket quantity must be less than 1,000,000")
          .optional(),
        currentQuantity: z.number().int().optional(),
        price: z
          .number()
          .min(0.01, "Ticket price must be greater than 0")
          .max(1000000, "Ticket price must be less than 1,000,000")
          .optional(),
        startDate: z
          .string()
          .datetime({ message: "Date must be in ISO format" })
          .transform((date) => new Date(date))
          .optional(),
        endDate: z
          .string()
          .datetime({ message: "Date must be in ISO format" })
          .transform((date) => new Date(date))
          .optional(),
        minPurchasePower: z
          .number()
          .int()
          .min(1, "Ticket min purchase power must be greater than 0")
          .max(100, "Ticket min purchase power must be less than 100")
          .optional(),
        maxPurchasePower: z
          .number()
          .int()
          .min(1, "Ticket max purchase power must be greater than 0")
          .max(100, "Ticket max purchase power must be less than 100")
          .optional(),
        isActive: z.boolean().default(true).optional(),
        password: z
          .string()
          .min(6, "Password must be at least 6 characters")
          .max(50, "Password must be less than 50 characters")
          .optional(),
      })
      .refine(
        (ev) => {
          if (ev.startDate && ev.endDate) {
            return ev.endDate > ev.startDate;
          }
          return true;
        },
        {
          message: "End date should be after start date",
          path: ["endDate"],
        },
      )
      .refine(
        (ev) => {
          if (ev.minPurchasePower && ev.maxPurchasePower) {
            return ev.maxPurchasePower >= ev.minPurchasePower;
          }
          return true;
        },
        {
          message: "Max purchase power must be greater than or equal to min purchase power",
          path: ["maxPurchasePower"],
        },
      )
      .array()
      .optional(),

    attachments: z
      .object({
        id: z.string().uuid("Please enter a valid attachment").optional(),
        attachmentType: z
          .nativeEnum(EventAttachmentType, {
            required_error: "Attachment type is required",
            invalid_type_error: "Invalid attachment type",
          })
          .optional(),
        attachmentUrl: z
          .string()
          .regex(REGEX_PATTERNS.ASSET_URL, "Please enter a valid url")
          .optional(),
      })
      .array()
      .optional(),
  })
  .refine(
    (ev) => {
      if (ev.startDate && ev.endDate) {
        return ev.endDate > ev.startDate;
      }
      return true;
    },
    {
      message: "End date should be after start date",
      path: ["endDate"],
    },
  );

export const getEventSlugAvailabilitySchema = z.object({
  slug: z.string({ required_error: "Event slug is required" }),
});

export const postEventCategorySchema = z.object({
  title: z.string({ required_error: "Event name is required" }),
});

export const updateEventCategorySchema = z.object({
  title: z.string({ required_error: "Event name is required" }),
});

export const postSaveEventSchema = z.object({
  eventSlug: z.string({ required_error: "Event slug is required" }),
});
