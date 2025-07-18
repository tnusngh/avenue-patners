import { z } from "zod";
import logger from "@/lib/logger";
import { enforceAuthMiddleware } from "@/middlewares/enforce-auth-middleware";
import factory from "@/lib/factory";
import { getUserMiddleware, customZValidator } from "@/middlewares";
import { TeamService } from "@/db/services/team.service";

const E164_REGEX = /^\+[1-9]\d{1,14}$/;

const addTeamMemberSchema = z.object({
  phoneNumber: z
    .string()
    .regex(E164_REGEX, "Phone number must be in E.164 format (e.g. +1234567890)")
    .trim(),
  firstName: z.string().min(1, "First name is required for new users").optional(),
  lastName: z.string().optional(),
  roleIds: z
    .array(z.string().uuid("Invalid role ID format"))
    .min(1, "At least one role is required"),
  eventId: z.string().uuid("Invalid event ID format").optional(),
});

const addTeamMemberParamSchema = z.object({
  organizerId: z.string().uuid("Invalid organizer ID format"),
});

export const addTeamMemberHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  customZValidator("param", addTeamMemberParamSchema),
  customZValidator("json", addTeamMemberSchema),
  async (c) => {
    try {
      const { organizerId } = c.req.valid("param");
      const { phoneNumber, firstName, lastName, roleIds, eventId } = c.req.valid("json");

      const result = await TeamService.addTeamMemberByPhone({
        phoneNumber,
        firstName,
        lastName,
        organizerId,
        roleIds,
        eventId,
      });

      if (result.assignments.length === 0) {
        return c.json(
          {
            message: result.message,
            existingAssignments: result.skippedRoles,
          },
          400,
        );
      }

      return c.json(
        {
          message: "Team member added successfully",
          user: result.user,
          assignedRoles: result.assignedRoles,
          skippedRoles: result.skippedRoles,
          assignments: result.assignments,
        },
        201,
      );
    } catch (err: any) {
      if (err.message === "One or more roles not found or do not belong to this organizer") {
        return c.json(
          { error: "One or more roles not found or do not belong to this organizer" },
          400,
        );
      }

      if (err.message === "User not found. firstName is required to create a new user.") {
        return c.json(
          { error: "User not found. Please provide firstName to create a new user." },
          404,
        );
      }

      logger.error("Failed to add team member", {
        module: "organizer",
        error: err.message || err,
      });
      return c.json({ error: "Internal server error" }, 500);
    }
  },
);
