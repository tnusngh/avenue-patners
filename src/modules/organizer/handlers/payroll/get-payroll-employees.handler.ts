import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares/validate-request.middleware";
import { organizerIdParamSchema } from "../../payroll.schema";
import { PayrollService } from "@/db/services/payroll.service";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { requirePermission } from "@/middlewares/enforce-permission.middleware";
import { PermissionKey } from "@/constants/permissions";

/**
 * Get all payroll employees for an organizer
 *
 * @route GET /organizer/:organizerId/payroll/employees
 * @access Requires PAYROLL_READ permission
 */
export const getPayrollEmployeesHandler = factory.createHandlers(
  requirePermission(PermissionKey.PAYROLL_READ),
  customZValidator("param", organizerIdParamSchema),
  async (c) => {
    try {
      const { organizerId } = c.req.valid("param");

      const employees = await PayrollService.getPayrollEmployees(organizerId);

      // Transform the data to include Stripe verification status and other payroll-specific info
      const payrollEmployees = employees.map((employee) => {
        const stats = employee.stats || {};

        return {
          id: employee.id,
          userId: employee.userId,
          name: employee.name,
          email: employee.email,
          phone: employee.phone,
          country: employee.country,
          currency: employee.currency,

          // User information
          user: (employee as any).user
            ? {
                id: (employee as any).user.id,
                firstName: (employee as any).user.firstName,
                lastName: (employee as any).user.lastName,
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
            isPayrollEnabled: stats.isPayrollEnabled ?? false,
            payrollType: stats.payrollType || "custom",
            lastPayrollAmount: stats.lastPayrollAmount || null,
            lastPayrollDate: stats.lastPayrollDate || employee.lastPayoutDate,
            totalPayoutPaidAmount: stats.totalPayoutPaidAmount || 0,
          },

          // Status indicators for UI
          status: {
            isActive: employee.isActive,
            needsStripeVerification: !employee.isStripeOnboarded,
            canReceivePayments:
              employee.isActive && employee.isStripeOnboarded && (stats.isPayrollEnabled ?? false),
          },

          // Timestamps
          createdAt: employee.createdAt,
          updatedAt: employee.updatedAt,
        };
      });

      logger.info(
        `Retrieved ${payrollEmployees.length} payroll employees for organizer ${organizerId}`,
        {
          module: "payroll",
          action: "handler:getPayrollEmployeesHandler",
          organizerId,
          count: payrollEmployees.length,
        },
      );

      return c.json(
        {
          message: "Payroll employees retrieved successfully",
          payload: {
            employees: payrollEmployees,
            summary: {
              total: payrollEmployees.length,
              verified: payrollEmployees.filter((emp) => emp.isStripeOnboarded).length,
              pendingVerification: payrollEmployees.filter((emp) => !emp.isStripeOnboarded).length,
              canReceivePayments: payrollEmployees.filter((emp) => emp.status.canReceivePayments)
                .length,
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
