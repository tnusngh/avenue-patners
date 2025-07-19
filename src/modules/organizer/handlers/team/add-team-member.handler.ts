import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares";
import { UserService } from "@/db/services/user.service";
import { REGEX_PATTERNS } from "@/constants/regex-patterns";
import { PermissionGuards } from "../../../../middlewares/enforce-permission.middleware";

const addTeamMemberSchema = z.object({
  phoneNumber: z
    .string()
    .regex(REGEX_PATTERNS.PHONE, "Phone number must be in E.164 format (e.g. +1234567890)")
    .trim(),
  firstName: z.string().min(1, "First name is required for new users").optional(),
  lastName: z.string().optional(),
  email: z.string().email("Invalid email address").optional(),
});

const addTeamMemberParamSchema = z.object({
  organizerId: z.string().uuid("Invalid organizer ID format"),
});

export const addTeamMemberHandler = factory.createHandlers(
  PermissionGuards.team.manage(),
  customZValidator("param", addTeamMemberParamSchema),
  customZValidator("json", addTeamMemberSchema),
  async (c) => {
    let phoneNumber, firstName, lastName, email, organizerId;
    try {
      organizerId = c.req.valid("param").organizerId;
      ({ phoneNumber, firstName, lastName, email } = c.req.valid("json"));

      // Check if user exists by phone number using UserService
      let user = await UserService.getByPhoneNumber(phoneNumber);

      // If user doesn't exist, create a new user
      if (!user) {
        if (!firstName) {
          throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
            res: c.json({
              message: "firstName is required to create a new user",
              errors: {
                firstName: "firstName is required to create a new user",
              },
            }),
          });
        }

        const [newUser] = await UserService.create(phoneNumber, {
          firstName,
          lastName,
          email,
        });

        user = newUser;

        return c.json(
          {
            message: "New user created successfully",
            payload: {
              id: user.id,
              firstName: user.firstName,
              lastName: user.lastName,
              email: user.email,
              phoneNumber: user.phoneNumber,
            },
          },
          StatusCodes.HTTP_201_CREATED,
        );
      }

      return c.json(
        {
          message: "User already exists",
          payload: {
            id: user.id,
            firstName: user.firstName,
            lastName: user.lastName,
            email: user.email,
            phoneNumber: user.phoneNumber,
          },
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (err: any) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Failed to add team member", {
        module: "organizer",
        action: "handler:addTeamMemberHandler",
        error: err,
        input: { phoneNumber, firstName, lastName, email, organizerId },
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
