import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares/validate-request.middleware";
import { z } from "zod";
import { PayrollService } from "@/db/services/payroll.service";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { requirePermission } from "@/middlewares/enforce-permission.middleware";
import { PermissionKey } from "@/constants/permissions";

// Route parameter schema
const restorePayrollEmployeeParamSchema = z.object({
  organizerId: z.string().uuid("Invalid organizer ID format"),
  memberId: z.string().uuid("Invalid member ID format"),
});

/**
 * Restore a payroll employee (from archived or deleted state)
 *
 * @route POST /organizer/:organizerId/payroll/employees/:memberId/restore
 * @access Requires PAYROLL_UPDATE permission
 *
 * This endpoint will:
 * - Clear deletedAt if employee was soft-deleted
 * - Set isPayrollEnabled to true if employee was archived
 * - Restore employee to active payroll status
 */
export const restorePayrollEmployeeHandler = factory.createHandlers(
  requirePermission(PermissionKey.PAYROLL_UPDATE),
  customZValidator("param", restorePayrollEmployeeParamSchema),
  async (c) => {
    try {
      const { organizerId, memberId } = c.req.valid("param");

      logger.info("Restore payroll employee request", {
        module: "payroll",
        action: "handler:restorePayrollEmployeeHandler",
        organizerId,
        memberId,
      });

      const restoredEmployee = await PayrollService.restorePayrollEmployee(organizerId, memberId);

      return c.json(
        {
          message: "Payroll employee restored successfully",
          payload: {
            id: restoredEmployee.id,
            isPayrollEnabled: restoredEmployee.isPayrollEnabled,
            deletedAt: restoredEmployee.deletedAt,
            status: {
              isActive: restoredEmployee.isActive,
              isArchived: !restoredEmployee.isPayrollEnabled && !restoredEmployee.deletedAt,
              isDeleted: !!restoredEmployee.deletedAt,
              canReceivePayments:
                restoredEmployee.isActive &&
                restoredEmployee.isStripeOnboarded &&
                restoredEmployee.isPayrollEnabled,
            },
          },
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }

      // Handle not found errors
      if (error instanceof Error && error.message.includes("not found")) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: error.message }),
        });
      }

      logger.error("Error in restorePayrollEmployeeHandler", {
        module: "payroll",
        action: "handler:restorePayrollEmployeeHandler",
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
