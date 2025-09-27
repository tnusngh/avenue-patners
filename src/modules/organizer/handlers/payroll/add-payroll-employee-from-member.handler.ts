import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares/validate-request.middleware";
import { organizerIdParamSchema, addPayrollEmployeeFromMemberSchema } from "../../payroll.schema";
import { PayrollService } from "@/db/services/payroll.service";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { requirePermission } from "@/middlewares/enforce-permission.middleware";
import { PermissionKey } from "@/constants/permissions";

/**
 * Add an existing team member to payroll
 *
 * @route POST /organizer/:organizerId/payroll/employees/from-member
 * @access Requires PAYROLL_CREATE permission
 */
export const addPayrollEmployeeFromMemberHandler = factory.createHandlers(
  requirePermission(PermissionKey.PAYROLL_CREATE),
  customZValidator("param", organizerIdParamSchema),
  customZValidator("json", addPayrollEmployeeFromMemberSchema),
  async (c) => {
    try {
      const { organizerId } = c.req.valid("param");
      const { memberId, roleIds } = c.req.valid("json");

      // Enable payroll for the member with specified roles
      const updatedMember = await PayrollService.enablePayrollForMember(
        organizerId,
        memberId,
        roleIds,
      );

      logger.info(`Added team member ${memberId} to payroll for organizer ${organizerId}`, {
        module: "payroll",
        action: "handler:addPayrollEmployeeFromMemberHandler",
        organizerId,
        memberId,
      });

      return c.json(
        {
          message: "Team member added to payroll successfully",
          payload: {
            member: {
              id: updatedMember.id,
              name: updatedMember.firstName,
              lastName: updatedMember.lastName,
              email: updatedMember.email,
              phone: updatedMember.phone,
              isStripeOnboarded: updatedMember.isStripeOnboarded,
              payrollEnabled: updatedMember.isPayrollEnabled,
            },
          },
        },
        StatusCodes.HTTP_201_CREATED,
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
              message: "Team member not found or not active",
              errors: {
                memberId: "Team member not found or not active",
              },
            }),
          });
        }
      }

      logger.error("Error in addPayrollEmployeeFromMemberHandler", {
        module: "payroll",
        action: "handler:addPayrollEmployeeFromMemberHandler",
        organizerId: c.req.valid("param").organizerId,
        error: error,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
