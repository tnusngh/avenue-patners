import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares";
import { UserService } from "@/db/services/user.service";
import { TeamService } from "@/db/services/team.service";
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
  roleIds: z
    .array(z.string().uuid("Invalid role ID format"))
    .min(1, "At least one role is required")
    .optional(),
  eventId: z.string().uuid("Invalid event ID format").optional(),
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

        const [newUser] = await UserService.create(phoneNumber);

        user = newUser;
      }

      // Check if user is already a payroll member for this organizer by phone number
      const existingPayrollMember = await TeamService.getByOrganizerIdAndPhoneNumber(
        organizerId,
        phoneNumber,
      );

      let newMember;
      if (existingPayrollMember && existingPayrollMember.isPayrollMember) {
        // User is already a payroll member, update to also be a team member
        newMember = await TeamService.updateById(existingPayrollMember.id, {
          isTeamMember: true,
          firstName: firstName || existingPayrollMember.firstName,
          lastName: lastName || existingPayrollMember.lastName,
          email: email || existingPayrollMember.email,
        });
      } else {
        // User is not a payroll member, create a new team member
        newMember = await TeamService.createTeamMember({
          firstName,
          lastName,
          email,
          phone: phoneNumber,
          organizerId,
          userId: user.id,
          isTeamMember: true,
        });
      }

      const isExistingMember = existingPayrollMember && existingPayrollMember.isPayrollMember;

      return c.json(
        {
          message: isExistingMember
            ? "Team member status updated successfully"
            : "Team member added successfully",
          payload: newMember,
        },
        StatusCodes.HTTP_201_CREATED,
      );

      // create new member for organizer
    } catch (err: any) {
      if (err instanceof HTTPException) {
        throw err;
      }

      if (err.message === "User not found") {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: "User not found" }),
        });
      }

      if (err.message === "One or more roles not found or do not belong to this organizer") {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "One or more roles not found or do not belong to this organizer",
          }),
        });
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
