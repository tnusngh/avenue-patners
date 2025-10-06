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
const deletePayrollEmployeeParamSchema = z.object({
  organizerId: z.string().uuid("Invalid organizer ID format"),
  memberId: z.string().uuid("Invalid member ID format"),
});

// Query parameter schema for delete action type
const deletePayrollEmployeeQuerySchema = z.object({
  action: z
    .enum(["archive", "delete"], {
      required_error: "Action is required",
      invalid_type_error: "Action must be either 'archive' or 'delete'",
    })
    .describe(
      "archive: disables payroll (isPayrollEnabled=false), delete: soft delete (sets deletedAt)",
    ),
});

/**
 * Delete or archive a payroll employee
 *
 * @route DELETE /organizer/:organizerId/payroll/employees/:memberId
 * @query action=archive|delete
 * @access Requires PAYROLL_DELETE permission
 *
 * Actions:
 * - archive: Sets isPayrollEnabled to false (employee is archived but not deleted)
 * - delete: Soft deletes the employee (sets deletedAt timestamp)
 */
export const deletePayrollEmployeeHandler = factory.createHandlers(
  requirePermission(PermissionKey.PAYROLL_DELETE),
  customZValidator("param", deletePayrollEmployeeParamSchema),
  customZValidator("query", deletePayrollEmployeeQuerySchema),
  async (c) => {
    try {
      const { organizerId, memberId } = c.req.valid("param");
      const { action } = c.req.valid("query");

      logger.info("Delete/archive payroll employee request", {
        module: "payroll",
        action: "handler:deletePayrollEmployeeHandler",
        organizerId,
        memberId,
        deleteAction: action,
      });

      if (action === "archive") {
        // Archive: Set isPayrollEnabled to false
        const archivedEmployee = await PayrollService.archivePayrollEmployee(organizerId, memberId);

        return c.json(
          {
            message: "Payroll employee archived successfully",
            payload: {
              id: archivedEmployee.id,
              isPayrollEnabled: archivedEmployee.isPayrollEnabled,
              action: "archived",
            },
          },
          StatusCodes.HTTP_200_OK,
        );
      } else {
        // Delete: Soft delete (set deletedAt)
        const deletedEmployee = await PayrollService.deletePayrollEmployee(organizerId, memberId);

        return c.json(
          {
            message: "Payroll employee deleted successfully",
            payload: {
              id: deletedEmployee.id,
              deletedAt: deletedEmployee.deletedAt,
              action: "deleted",
            },
          },
          StatusCodes.HTTP_200_OK,
        );
      }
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

      logger.error("Error in deletePayrollEmployeeHandler", {
        module: "payroll",
        action: "handler:deletePayrollEmployeeHandler",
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
