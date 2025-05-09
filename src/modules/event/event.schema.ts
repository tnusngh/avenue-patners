import { z } from "zod";
import { EventType } from "@/db/schema/event/events.db";
import { Timezones } from "@/constants/timezones-enum";
import { EventAttachmentType } from "../../db/schema/event/event_attachments.db";

export const postEventSchema = z
  .object({
    eventName: z
      .string({ required_error: "Event name is required" })
      .min(1, { message: "Event name is required" }),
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
    openTime: z.string({ required_error: "Open time is required" }),
    categoryId: z
      .string({ required_error: "categoryId is required" })
      .uuid("Please enter a valid category"),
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
          .min(1, "Ticket min purchase power must be greater than 0"),
        maxPurchasePower: z
          .number({ required_error: "Ticket max purchase power is required" })
          .min(1, "Ticket max purchase power must be greater than 0"),
        isActive: z.boolean().default(true),
        password: z.string().optional(),
      })
      .refine((tic) => tic.endDate > tic.startDate, {
        message: "End date should be after start date",
        path: ["endDate"],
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
          .url("Invalid attachment URL"),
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
    eventName: z.string().min(1, { message: "Event name is required" }).optional(),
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
    eventSlug: z.string().optional(),
    openTime: z.string().optional(),
    categoryId: z.string().uuid("Please enter a valid category").optional(),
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
        id: z.string().uuid("Please enter a valid line up").optional(),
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
        id: z.string().uuid("Please enter a valid ticket").optional(),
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
          .datetime({ message: "Date must be in ISO format" })
          .transform((date) => new Date(date))
          .optional(),
        endDate: z
          .string()
          .datetime({ message: "Date must be in ISO format" })
          .transform((date) => new Date(date))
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
        password: z.string().optional(),
      })
      .refine(
        (ev) => {
          if (ev.startDate && ev.endDate) {
            return ev.endDate > ev.startDate;
          } else {
            return true; // if dates are missing, ignore this
          }
        },
        {
          message: "End date should be after start date",
          path: ["endDate"],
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
        attachmentUrl: z.string().optional(),
      })
      .array()
      .optional(),
  })
  .refine(
    (ev) => {
      if (ev.startDate && ev.endDate) {
        return ev.endDate > ev.startDate;
      } else {
        return true; // if dates are missing, ignore this
      }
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
