import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares/validate-request.middleware";
import { z } from "zod";
import { REGEX_PATTERNS } from "@/constants/regex-patterns";
import { PayrollService } from "@/db/services/payroll.service";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { requirePermission } from "@/middlewares/enforce-permission.middleware";
import { PermissionKey } from "@/constants/permissions";

// Schema for updating payroll employee
const updatePayrollEmployeeSchema = z.object({
  firstName: z.string().min(1).max(100).trim().optional(),
  lastName: z.string().min(1).max(100).trim().optional(),
  email: z.string().email().max(100).trim().toLowerCase().optional(),
  phone: z
    .string()
    .regex(REGEX_PATTERNS.PHONE, {
      message: "Please enter phone number in correct format eg: +1234567890",
    })
    .optional(),
  isPayrollEnabled: z.boolean().optional(),
});

// Route parameter schema for organizer and member
const organizerMemberParamSchema = z.object({
  organizerId: z.string().uuid("Invalid organizer ID format"),
  memberId: z.string().uuid("Invalid member ID format"),
});

/**
 * Update payroll employee information
 *
 * @route PATCH /organizer/:organizerId/payroll/employees/:memberId
 * @access Requires PAYROLL_UPDATE permission
 */
export const updatePayrollEmployeeHandler = factory.createHandlers(
  requirePermission(PermissionKey.PAYROLL_UPDATE),
  customZValidator("param", organizerMemberParamSchema),
  customZValidator("json", updatePayrollEmployeeSchema),
  async (c) => {
    try {
      const { organizerId, memberId } = c.req.valid("param");
      const updateData = c.req.valid("json");

      let updatedMember;

      // Handle payroll enable/disable
      if (updateData.isPayrollEnabled !== undefined) {
        if (updateData.isPayrollEnabled) {
          updatedMember = await PayrollService.enablePayrollForMember(organizerId, memberId);
        } else {
          updatedMember = await PayrollService.disablePayrollForMember(organizerId, memberId);
        }
      }

      // Handle other updates (name, email, phone)
      const { isPayrollEnabled, ...otherUpdates } = updateData;
      if (Object.keys(otherUpdates).length > 0) {
        updatedMember = await PayrollService.updatePayrollEmployee(
          organizerId,
          memberId,
          otherUpdates,
        );
      }

      logger.audit(`Updated payroll employee ${memberId} for organizer ${organizerId}`, {
        module: "payroll",
        action: "handler:updatePayrollEmployeeHandler",
        organizerId,
        memberId,
        updates: Object.keys(updateData),
      });

      return c.json(
        {
          message: "Payroll employee updated successfully",
          payload: {
            member: updatedMember
              ? {
                  id: updatedMember.id,
                  firstName: updatedMember.firstName,
                  lastName: updatedMember.lastName,
                  email: updatedMember.email,
                  phone: updatedMember.phone,
                  isStripeOnboarded: updatedMember.isStripeOnboarded,
                  payrollEnabled: updatedMember.isPayrollEnabled ?? false,
                }
              : null,
          },
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }

      // Handle specific errors
      if (error instanceof Error) {
        if (error.message === "Member not found or not active") {
          throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
            res: c.json({
              message: "Payroll employee not found or not active",
              errors: {
                memberId: "Payroll employee not found or not active",
              },
            }),
          });
        }
      }

      logger.error("Error in updatePayrollEmployeeHandler", {
        module: "payroll",
        action: "handler:updatePayrollEmployeeHandler",
        organizerId: c.req.valid("param").organizerId,
        memberId: c.req.valid("param").memberId,
        error: error,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
