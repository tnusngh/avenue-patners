import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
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
  email: z.string().email("Invalid email address").optional(),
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
    let phoneNumber, firstName, lastName, email, eventId, organizerId;
    try {
      organizerId = c.req.valid("param").organizerId;
      ({ phoneNumber, firstName, lastName, email, eventId } = c.req.valid("json"));

      // Log the current user and check permissions
      const currentUser = c.get("user");
      logger.info("Adding team member - checking permissions", {
        module: "organizer",
        currentUserId: currentUser?.id,
        organizerId,
        phoneNumber,
        firstName,
        lastName,
        email,
        eventId,
      });

      const result = await TeamService.addTeamMemberByPhone({
        phoneNumber,
        firstName,
        lastName,
        email,
        organizerId,
        eventId,
      });

      logger.info("TeamService.addTeamMemberByPhone completed", {
        module: "organizer",
        result: result,
        assignmentsCount: result.assignments?.length || 0,
      });

      if (result.assignments.length === 0) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({ message: result.message }),
        });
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
      logger.error("Failed to add team member", {
        module: "organizer",
        error: err,
        stack: err?.stack,
        input: { phoneNumber, firstName, lastName, email, organizerId, eventId },
      });
      if (err instanceof z.ZodError) {
        return c.json({ error: "Validation error", details: err.issues }, 400);
      }
      return c.json(
        {
          error: err.message || String(err) || "Internal server error",
          details: err,
        },
        400,
      );
    }
  },
);
