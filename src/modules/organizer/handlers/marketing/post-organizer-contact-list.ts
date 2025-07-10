import factory from "@/lib/factory";
import {
  customZValidator,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  enforceSameOrganizer,
  getUserMiddleware,
} from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { ContactListsService } from "@/db/services/contact-lists.service";

export const postOrganizerContactListHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid(),
    }),
  ),
  enforceSameOrganizer("params", "organizerId"),
  customZValidator(
    "json",
    z.object({
      title: z.string().min(1, "Name is required"),
      description: z.string().optional(),
      contacts: z
        .object({
          userId: z.string().uuid().optional(),
          organizerCustomerId: z.string().uuid().optional(),
          firstName: z.string().min(1, "First name is required"),
          lastName: z.string().optional(),
          email: z.string().email("Invalid email format").optional(),
          phone: z.string().optional(),
        })
        .array()
        .min(1, "At least one contact is required"),
    }),
  ),
  async (c) => {
    const { organizerId } = c.req.valid("param");
    const { title, description, contacts } = c.req.valid("json");

    try {
      await ContactListsService.create({
        title,
        description,
        contacts,
        organizerId,
      });

      return c.json(
        {
          message: "Contact list created successfully",
        },
        {
          status: StatusCodes.HTTP_201_CREATED,
        },
      );
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error creating contact list", {
        error: err,
        module: "marketing",
        action: "handler:postOrganizerContactList",
        organizerId,
        payload: {
          title,
          description,
          contacts,
        },
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
