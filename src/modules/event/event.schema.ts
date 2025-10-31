import { z } from "zod";
import { EventType } from "@/db/schema/event/events.db";
import { Timezones } from "@/constants/timezones-enum";
import { EventAttachmentType } from "@/db/schema";
import { REGEX_PATTERNS } from "@/constants/regex-patterns";

export const postEventSchema = z
  .object({
    organizerId: z.string().uuid("Please enter a valid organizer"),
    draftEventId: z.string().uuid("Please enter a valid draft event").optional(),
    name: z
      .string({ required_error: "Event name is required" })
      .min(1, { message: "Event name is required" })
      .trim(),
    type: z.nativeEnum(EventType, { required_error: "Event type is required" }),
    timezone: z.nativeEnum(Timezones, {
      required_error: "Timezone is required",
      message: "Please select a valid timezone",
    }),
    startDate: z
      .string({ required_error: "Start date is required" })
      .datetime({ message: "Date must be in ISO format", offset: true })
      .transform((date) => new Date(date)),
    endDate: z
      .string({ required_error: "End date is required" })
      .datetime({ message: "Date must be in ISO format", offset: true })
      .transform((date) => new Date(date)),
    openTime: z.string({ required_error: "Open time is required" }),
    categoryId: z.string().uuid("Please enter a valid category").optional().nullable(),
    venueName: z.string().trim().optional(),
    venueAddress: z.string().trim().optional(),
    description: z.string().trim().optional(),
    refundPolicy: z.string().trim().optional().nullable(),
    isShowAttendee: z.boolean().default(true),
    isPublic: z.boolean().default(true),
    isActive: z.boolean().default(true),
    flyer: z.string({ required_error: "Event flyer is required" }),
    // .regex(REGEX_PATTERNS.ASSET_URL, "Please enter a valid url"),
    slug: z
      .string({ required_error: "Event slug is required" })
      // .regex(
      //   REGEX_PATTERNS.SLUG,
      //   "Invalid slug format. Use only lowercase letters, numbers, and hyphens",
      // )
      .min(3, { message: "Slug must be at least 3 characters" }),
    latitude: z.string().optional().nullable(),
    longitude: z.string().optional().nullable(),

    lineUps: z
      .object({
        id: z.string().uuid("Please enter a valid line up").optional(),
        artistName: z.string({ required_error: "please enter artist name" }).min(1).trim(),
        artistSocial: z.string({ required_error: "Please enter artist social" }).trim().optional(),
        artistFlyer: z
          .string()
          // .regex(REGEX_PATTERNS.ASSET_URL, "Please enter a valid url")
          .optional()
          .nullable(),
        performanceOrder: z
          .number({ required_error: "Please enter performance order" })
          .int()
          .min(1),
        performanceTime: z.string().optional(),
      })
      .array()
      .optional(),

    tickets: z
      .object({
        id: z.string().uuid("Please enter a valid ticket").optional(),
        name: z.string({ required_error: "Ticket name is required" }).min(1).trim(),
        description: z.string().trim().optional(),
        quantity: z
          .number({ required_error: "Ticket quantity is required", invalid_type_error: "You can't use decimals in ticket quantity" })
          .int()
          .min(1, "Ticket quantity must be greater than 0"),
        price: z.number({ required_error: "Ticket price is required" }),
        startDate: z
          .string({ required_error: "Ticket start date is required" })
          .datetime({ message: "Date must be in ISO format", offset: true })
          .transform((date) => new Date(date))
          .optional()
          .nullable(),
        endDate: z
          .string({ required_error: "Ticket end date is required" })
          .datetime({ message: "Date must be in ISO format", offset: true })
          .transform((date) => new Date(date))
          .optional()
          .nullable(),
        isDefaultDate: z.boolean().default(false).optional(),
        minPurchasePower: z
          .number({ required_error: "Ticket min purchase power is required" })
          .int()
          .min(1, "Ticket min purchase power must be greater than 0")
          .optional()
          .nullable(),
        maxPurchasePower: z
          .number({ required_error: "Ticket max purchase power is required" })
          .int()
          .min(1, "Ticket max purchase power must be greater than 0")
          .optional()
          .nullable(),
        isActive: z.boolean().default(true),
        isPublic: z.boolean().default(true).optional(),
        isPasswordProtected: z.boolean().default(false).optional(),
        password: z.string().min(6, "Password must be at least 6 characters").optional(),
        order: z.number().int().min(0).default(0).optional(),
      })
      .refine(
        (tic) => {
          // Only validate if both dates exist
          if (tic.endDate && tic.startDate) {
            return tic.endDate > tic.startDate;
          }
          return true;
        },
        {
          message: "End date should be after start date",
          path: ["endDate"],
        },
      )
      .refine(
        (tic) => {
          // Only validate if both purchase powers exist
          if (tic.maxPurchasePower && tic.minPurchasePower) {
            return tic.maxPurchasePower >= tic.minPurchasePower;
          }
          return true;
        },
        {
          message: "Max purchase power must be greater than or equal to min purchase power",
          path: ["maxPurchasePower"],
        },
      )
      .array(),

    attachments: z
      .object({
        id: z.string().uuid("Please enter a valid attachment").optional(),
        type: z.nativeEnum(EventAttachmentType, {
          required_error: "Attachment type is required",
          invalid_type_error: "Invalid attachment type",
        }),
        url: z.string({ required_error: "Attachment URL is required" }),
        // .regex(REGEX_PATTERNS.ASSET_URL, "Please enter a valid url"),
        order: z.number().optional(),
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
    name: z.string().min(1, { message: "Event name is required" }).trim().optional(),
    type: z.nativeEnum(EventType, { required_error: "Event type is required" }).optional(),
    timezone: z.nativeEnum(Timezones, { message: "Please select the valid timezone" }).optional(),
    startDate: z
      .string()
      .datetime({ message: "Date must be in ISO format", offset: true })
      .transform((date) => new Date(date))
      .optional(),
    endDate: z
      .string()
      .datetime({ message: "Date must be in ISO format", offset: true })
      .transform((date) => new Date(date))
      .optional(),
    slug: z
      .string()
      .regex(
        REGEX_PATTERNS.SLUG,
        "Invalid slug format. Use only lowercase letters, numbers, and hyphens",
      )
      .min(3, { message: "Slug must be at least 3 characters" })
      .optional(),
    openTime: z.string().optional(),
    categoryId: z.string().uuid("Please enter a valid category").optional().nullable(),
    venueName: z.string().trim().optional(),
    venueAddress: z.string().trim().optional(),
    description: z.string().trim().optional().nullable(),
    refundPolicy: z.string().trim().optional().nullable(),
    isShowAttendee: z.boolean().optional(),
    isPublic: z.boolean().optional(),
    isActive: z.boolean().optional(),
    flyer: z.string().optional(),
    // .regex(REGEX_PATTERNS.ASSET_URL, "Please enter a valid url"),
    latitude: z.string().optional().nullable(),
    longitude: z.string().optional().nullable(),

    lineUps: z
      .object({
        id: z.string().uuid("Please enter a valid line up").optional(),
        artistName: z
          .string({ required_error: "please enter artist name" })
          .min(1)
          .trim()
          .optional(),
        artistSocial: z.string({ required_error: "Please enter artist social" }).trim().optional(),
        artistFlyer: z
          .string()
          // .regex(REGEX_PATTERNS.ASSET_URL, "Please enter a valid url")
          .nullable()
          .optional(),
        performanceOrder: z
          .number({ required_error: "Please enter performance order" })
          .int()
          .min(1)
          .optional(),
        performanceTime: z.string().optional(),
      })
      .array()
      .optional(),

    tickets: z
      .object({
        name: z.string().min(1).trim().optional(),
        description: z.string().trim().optional(),
        id: z.string().uuid("Please enter a valid ticket").optional(),
        quantity: z.number({ invalid_type_error: "You can't use decimals in ticket quantity" }).int().min(1, "Ticket quantity must be greater than 0").optional(),
        price: z.number().optional(),
        startDate: z
          .string()
          .datetime({ message: "Date must be in ISO format", offset: true })
          .transform((date) => new Date(date))
          .optional(),
        endDate: z
          .string()
          .datetime({ message: "Date must be in ISO format", offset: true })
          .transform((date) => new Date(date))
          .optional(),
        isDefaultDate: z.boolean().default(false).optional(),
        minPurchasePower: z
          .number()
          .int()
          .min(1, "Ticket min purchase power must be greater than 0")
          .optional(),
        maxPurchasePower: z
          .number()
          .int()
          .min(1, "Ticket max purchase power must be greater than 0")
          .optional(),
        isActive: z.boolean().default(true).optional(),
        isPasswordProtected: z.boolean().default(false).optional(),
        isPublic: z.boolean().default(true).optional(),
        password: z.string().min(6, "Password must be at least 6 characters").optional().nullable(),
        order: z.number().int().min(0).default(0).optional(),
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
        type: z
          .nativeEnum(EventAttachmentType, {
            required_error: "Attachment type is required",
            invalid_type_error: "Invalid attachment type",
          })
          .optional(),
        url: z
          .string()
          // .regex(REGEX_PATTERNS.ASSET_URL, "Please enter a valid url")
          .optional(),
        order: z.number().optional(),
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
  id: z.string().uuid("Please enter a valid event").optional(),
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

export const postEventDraftSchema = z.object({
  organizerId: z.string().uuid("Please enter a valid organizer"),
  draftEventId: z.string().uuid("Please enter a valid draft event").optional(),
  name: z.string().min(1, { message: "Event name is required" }).trim().optional(),
  type: z.nativeEnum(EventType).optional(),
  timezone: z
    .nativeEnum(Timezones, {
      message: "Please select a valid timezone",
    })
    .optional(),
  startDate: z
    .string()
    .datetime({ message: "Date must be in ISO format", offset: true })
    .transform((date) => new Date(date))
    .optional(),
  endDate: z
    .string()
    .datetime({ message: "Date must be in ISO format", offset: true })
    .transform((date) => new Date(date))
    .optional(),
  openTime: z.string().optional(),
  categoryId: z.string().uuid("Please enter a valid category").optional().nullable(),
  venueName: z.string().trim().optional(),
  venueAddress: z.string().trim().optional(),
  description: z.string().trim().optional(),
  refundPolicy: z.string().trim().optional().nullable(),
  isShowAttendee: z.boolean().optional(),
  isPublic: z.boolean().optional(),
  isActive: z.boolean().optional(),
  flyer: z.string({ message: "Please upload flyer" }).optional().nullable(),
  slug: z.string().min(3, { message: "Slug must be at least 3 characters" }).optional(),
  latitude: z.string().optional().nullable(),
  longitude: z.string().optional().nullable(),

  lineUps: z
    .object({
      id: z.string().uuid("Please enter a valid line up").optional(),
      artistName: z.string().min(1).trim().optional(),
      artistSocial: z.string().trim().optional(),
      artistFlyer: z.string().optional().nullable(),
      performanceOrder: z.number().int().min(1).optional(),
      performanceTime: z.string().optional(),
    })
    .array()
    .optional(),

  tickets: z
    .object({
      id: z.string().uuid("Please enter a valid ticket").optional(),
      name: z.string().min(1).trim().optional(),
      description: z.string().trim().optional(),
      quantity: z.number({ invalid_type_error: "You can't use decimals in ticket quantity" }).int().min(1, "Ticket quantity must be greater than 0").optional(),
      price: z.number().optional(),
      startDate: z
        .string()
        .datetime({ message: "Date must be in ISO format", offset: true })
        .transform((date) => new Date(date))
        .optional(),
      endDate: z
        .string()
        .datetime({ message: "Date must be in ISO format", offset: true })
        .transform((date) => new Date(date))
        .optional(),
      isDefaultDate: z.boolean().default(false).optional(),
      minPurchasePower: z
        .number()
        .int()
        .min(1, "Ticket min purchase power must be greater than 0")
        .optional()
        .nullable(),
      maxPurchasePower: z
        .number()
        .int()
        .min(1, "Ticket max purchase power must be greater than 0")
        .optional()
        .nullable(),
      isActive: z.boolean().optional(),
      isPublic: z.boolean().default(true).optional(),
      isPasswordProtected: z.boolean().default(false).optional(),
      password: z.string().min(6, "Password must be at least 6 characters").optional(),
      order: z.number().int().min(0).optional(),
    })
    .array()
    .optional(),

  attachments: z
    .object({
      id: z.string().uuid("Please enter a valid attachment").optional(),
      type: z
        .nativeEnum(EventAttachmentType, {
          required_error: "Attachment type is required",
          invalid_type_error: "Invalid attachment type",
        })
        .optional(),
      url: z.string().optional(),
      order: z.number().optional(),
    })
    .array()
    .optional(),
});
