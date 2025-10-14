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
const organizerIdParamSchema = z.object({
  organizerId: z.string().uuid("Invalid organizer ID format"),
});

// Query parameter schema for filtering employees
const getPayrollEmployeesQuerySchema = z.object({
  filter: z
    .enum(["active", "archived", "deleted", "all"], {
      invalid_type_error: "Filter must be one of: active, archived, deleted, all",
    })
    .optional()
    .default("active")
    .describe(
      "active: enabled employees, archived: disabled employees, deleted: soft-deleted employees, all: all employees",
    ),
});

/**
 * Get all payroll employees for an organizer
 *
 * @route GET /organizer/:organizerId/payroll/employees
 * @query filter=active|archived|deleted|all (default: active)
 * @access Requires PAYROLL_READ permission
 */
export const getPayrollEmployeesHandler = factory.createHandlers(
  requirePermission(PermissionKey.PAYROLL_READ),
  customZValidator("param", organizerIdParamSchema),
  customZValidator("query", getPayrollEmployeesQuerySchema),
  async (c) => {
    try {
      const { organizerId } = c.req.valid("param");
      const { filter } = c.req.valid("query");

      const employees = await PayrollService.getPayrollEmployees(organizerId, { filter });

      // Transform the data to include Stripe verification status and other payroll-specific info
      const payrollEmployees = employees.map((employee) => {
        return {
          id: employee.id,
          userId: employee.userId,
          name: employee.firstName + " " + employee.lastName,
          firstName: employee.firstName,
          lastName: employee.lastName,
          email: employee.email,
          phone: employee.phone,
          country: employee.country,
          currency: employee.currency,

          // User information
          user: (employee as any).user
            ? {
                id: (employee as any).user.id,
                name: (employee as any).user.firstName + " " + (employee as any).user.lastName,
                email: (employee as any).user.email,
                phoneNumber: (employee as any).user.phoneNumber,
              }
            : null,

          // Role information
          role: (employee as any).role
            ? {
                id: (employee as any).role.id,
                name: (employee as any).role.name,
                description: (employee as any).role.description,
              }
            : null,

          // Stripe verification status
          stripeAccountId: employee.stripeAccountId,
          isStripeOnboarded: employee.isStripeOnboarded,

          // Payroll-specific information
          payrollInfo: {
            isPayrollEnabled: employee.isPayrollEnabled,
            lastPayoutDate: employee.lastPayoutDate,
            totalPayoutPaidAmount: employee.totalPayoutPaidAmount || 0,
          },

          // Status indicators for UI
          status: {
            isActive: employee.isActive,
            isArchived: !employee.isPayrollEnabled && !employee.deletedAt,
            isDeleted: !!employee.deletedAt,
            needsStripeVerification: !employee.isStripeOnboarded,
            canReceivePayments:
              employee.isActive && employee.isStripeOnboarded && employee.isPayrollEnabled,
          },

          // Timestamps
          createdAt: employee.createdAt,
          updatedAt: employee.updatedAt,
          deletedAt: employee.deletedAt,
        };
      });

      return c.json(
        {
          message: "Payroll employees retrieved successfully",
          payload: {
            employees: payrollEmployees,
            filter: filter,
            summary: {
              total: payrollEmployees.length,
              verified: payrollEmployees.filter((emp) => emp.isStripeOnboarded).length,
              pendingVerification: payrollEmployees.filter((emp) => !emp.isStripeOnboarded).length,
              canReceivePayments: payrollEmployees.filter((emp) => emp.status.canReceivePayments)
                .length,
              archived: payrollEmployees.filter((emp) => emp.status.isArchived).length,
              deleted: payrollEmployees.filter((emp) => emp.status.isDeleted).length,
            },
          },
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }

      logger.error("Error in getPayrollEmployeesHandler", {
        module: "payroll",
        action: "handler:getPayrollEmployeesHandler",
        error: error,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
