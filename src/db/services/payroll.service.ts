import { db } from "@/db/connection";
import {
  organizerMembersTable,
  organizerMembersEventsTable,
  organizerRolesTable,
  payrollTransactionsTable,
  PayrollTransactionStatus,
  type NewPayrollTransaction,
  type PayrollTransaction,
  type UpdatePayrollTransaction,
  type OrganizerMember,
  type MemberStats,
} from "@/db/schema";
import { eq, and, desc, sql, inArray, isNull } from "drizzle-orm";
import logger from "@/lib/logger";
import { v4 as uuidv4 } from "uuid";

export namespace PayrollService {
  /**
   * Get all payroll employees for an organizer (members with "Payroll Employee" role)
   */
  export async function getPayrollEmployees(organizerId: string): Promise<OrganizerMember[]> {
    try {
      const members = await db.query.organizerMembersTable.findMany({
        where: and(
          eq(organizerMembersTable.organizerId, organizerId),
          eq(organizerMembersTable.isActive, true),
          isNull(organizerMembersTable.deletedAt),
        ),
        with: {
          user: {
            columns: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              phoneNumber: true,
            },
          },
          role: {
            columns: {
              id: true,
              name: true,
              description: true,
            },
          },
        },
        orderBy: [organizerMembersTable.createdAt],
      });

      // Filter to include members with payroll enabled
      const payrollEmployees = members.filter((member) => {
        // Check if member has payroll enabled in their stats
        return member.stats && member.stats.isPayrollEnabled === true;
      });

      return payrollEmployees;
    } catch (error) {
      logger.error("Error retrieving payroll employees:", {
        module: "payroll",
        action: "service:getPayrollEmployees",
        organizerId,
        error: error,
      });
      throw error;
    }
  }

  /**
   * Enable payroll for a member
   */
  export async function enablePayrollForMember(
    organizerId: string,
    memberId: string,
    roleIds?: string[],
  ): Promise<OrganizerMember> {
    try {
      // First verify the member belongs to this organizer
      const member = await db.query.organizerMembersTable.findFirst({
        where: and(
          eq(organizerMembersTable.id, memberId),
          eq(organizerMembersTable.organizerId, organizerId),
          eq(organizerMembersTable.isActive, true),
        ),
      });

      if (!member) {
        throw new Error("Member not found or not active");
      }

      // Validate that the provided roles exist and belong to this organizer
      if (!roleIds || roleIds.length === 0) {
        throw new Error("At least one role is required");
      }

      const roles = await db.query.organizerRolesTable.findMany({
        where: and(
          eq(organizerRolesTable.organizerId, organizerId),
          inArray(organizerRolesTable.id, roleIds),
        ),
      });

      if (roles.length !== roleIds.length) {
        throw new Error("One or more roles not found or don't belong to this organizer");
      }

      // Update member stats to enable payroll (keep existing role)
      const currentStats = member.stats || {};
      const updatedStats: MemberStats = {
        ...currentStats,
        payrollType: "custom",
        isPayrollEnabled: true,
      };

      // Set the first role as primary role in organizer_members
      const [updatedMember] = await db
        .update(organizerMembersTable)
        .set({
          roleId: roleIds[0], // Use the first role from frontend
          stats: updatedStats,
          updatedAt: new Date(),
        })
        .where(eq(organizerMembersTable.id, memberId))
        .returning();

      // Add additional roles to organizer_members_events if more than one role provided
      if (roleIds.length > 1) {
        const additionalRoles = roleIds.slice(1); // Skip the first role (already used as primary)
        const eventAssignments = additionalRoles.map((roleId) => ({
          userId: member.userId,
          organizerId: organizerId,
          eventId: null, // Global assignment (not event-specific)
          roleId: roleId,
        }));

        await db.insert(organizerMembersEventsTable).values(eventAssignments);
      }

      logger.info(`Enabled payroll for member ${memberId}`, {
        module: "payroll",
        action: "service:enablePayrollForMember",
        organizerId,
        memberId,
      });

      return updatedMember;
    } catch (error) {
      logger.error("Error enabling payroll for member:", {
        module: "payroll",
        action: "service:enablePayrollForMember",
        organizerId,
        memberId,
        error: error,
      });
      throw error;
    }
  }

  /**
   * Disable payroll for a member
   */
  export async function disablePayrollForMember(
    organizerId: string,
    memberId: string,
  ): Promise<OrganizerMember> {
    try {
      // First verify the member belongs to this organizer
      const member = await db.query.organizerMembersTable.findFirst({
        where: and(
          eq(organizerMembersTable.id, memberId),
          eq(organizerMembersTable.organizerId, organizerId),
          eq(organizerMembersTable.isActive, true),
        ),
      });

      if (!member) {
        throw new Error("Member not found or not active");
      }

      // Get the "Payroll Employee" role
      const payrollRole = await db.query.organizerRolesTable.findFirst({
        where: and(
          eq(organizerRolesTable.organizerId, organizerId),
          eq(organizerRolesTable.name, "Payroll Employee"),
        ),
      });

      if (!payrollRole) {
        throw new Error("Payroll Employee role not found");
      }

      // Update member stats to disable payroll
      const currentStats = member.stats || {};
      const updatedStats: MemberStats = {
        ...currentStats,
        isPayrollEnabled: false,
      };

      // Find a suitable replacement role (prefer Event Coordinator)
      let replacementRole = await db.query.organizerRolesTable.findFirst({
        where: and(
          eq(organizerRolesTable.organizerId, organizerId),
          eq(organizerRolesTable.name, "Event Coordinator"),
        ),
      });

      // If no Event Coordinator, use Administrator
      if (!replacementRole) {
        replacementRole = await db.query.organizerRolesTable.findFirst({
          where: and(
            eq(organizerRolesTable.organizerId, organizerId),
            eq(organizerRolesTable.name, "Administrator"),
          ),
        });
      }

      // If still no role found, get any available role
      if (!replacementRole) {
        replacementRole = await db.query.organizerRolesTable.findFirst({
          where: eq(organizerRolesTable.organizerId, organizerId),
        });
      }

      if (!replacementRole) {
        throw new Error("No suitable replacement role found");
      }

      const [updatedMember] = await db
        .update(organizerMembersTable)
        .set({
          roleId: replacementRole.id, // Replace with Event Coordinator or other suitable role
          stats: updatedStats,
          updatedAt: new Date(),
        })
        .where(eq(organizerMembersTable.id, memberId))
        .returning();

      logger.info(`Disabled payroll for member ${memberId}`, {
        module: "payroll",
        action: "service:disablePayrollForMember",
        organizerId,
        memberId,
      });

      return updatedMember;
    } catch (error) {
      logger.error("Error disabling payroll for member:", {
        module: "payroll",
        action: "service:disablePayrollForMember",
        organizerId,
        memberId,
        error: error,
      });
      throw error;
    }
  }

  /**
   * Create a payroll transaction
   */
  export async function createPayrollTransaction(
    transaction: Omit<NewPayrollTransaction, "id" | "createdAt" | "updatedAt">,
  ): Promise<PayrollTransaction> {
    try {
      const [newTransaction] = await db
        .insert(payrollTransactionsTable)
        .values({
          ...transaction,
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .returning();

      logger.info(`Created payroll transaction ${newTransaction.id}`, {
        module: "payroll",
        action: "service:createPayrollTransaction",
        transactionId: newTransaction.id,
        organizerId: transaction.organizerId,
        memberId: transaction.memberId,
        amount: transaction.amount,
      });

      return newTransaction;
    } catch (error) {
      logger.error("Error creating payroll transaction:", {
        module: "payroll",
        action: "service:createPayrollTransaction",
        error: error,
      });
      throw error;
    }
  }

  /**
   * Update a payroll transaction
   */
  export async function updatePayrollTransaction(
    transactionId: string,
    updates: UpdatePayrollTransaction,
  ): Promise<PayrollTransaction> {
    try {
      const [updatedTransaction] = await db
        .update(payrollTransactionsTable)
        .set({
          ...updates,
          updatedAt: new Date(),
        })
        .where(eq(payrollTransactionsTable.id, transactionId))
        .returning();

      logger.info(`Updated payroll transaction ${transactionId}`, {
        module: "payroll",
        action: "service:updatePayrollTransaction",
        transactionId,
        updates: Object.keys(updates),
      });

      return updatedTransaction;
    } catch (error) {
      logger.error("Error updating payroll transaction:", {
        module: "payroll",
        action: "service:updatePayrollTransaction",
        transactionId,
        error: error,
      });
      throw error;
    }
  }

  /**
   * Get payroll transactions for an organizer
   */
  export async function getPayrollTransactions(
    organizerId: string,
    options: {
      memberId?: string;
      status?: PayrollTransactionStatus;
      limit?: number;
      offset?: number;
    } = {},
  ): Promise<PayrollTransaction[]> {
    try {
      const { memberId, status, limit = 50, offset = 0 } = options;

      const whereConditions = [eq(payrollTransactionsTable.organizerId, organizerId)];

      if (memberId) {
        whereConditions.push(eq(payrollTransactionsTable.memberId, memberId));
      }

      if (status) {
        whereConditions.push(eq(payrollTransactionsTable.status, status));
      }

      const transactions = await db.query.payrollTransactionsTable.findMany({
        where: and(...whereConditions),
        with: {
          member: {
            columns: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
        orderBy: [desc(payrollTransactionsTable.createdAt)],
        limit,
        offset,
      });

      logger.info(`Retrieved ${transactions.length} payroll transactions`, {
        module: "payroll",
        action: "service:getPayrollTransactions",
        organizerId,
        count: transactions.length,
        filters: { memberId, status },
      });

      return transactions;
    } catch (error) {
      logger.error("Error retrieving payroll transactions:", {
        module: "payroll",
        action: "service:getPayrollTransactions",
        organizerId,
        error: error,
      });
      throw error;
    }
  }

  /**
   * Get payroll dashboard stats for an organizer
   */
  export async function getPayrollDashboardStats(organizerId: string) {
    try {
      // Get total payroll employees (those with payroll enabled)
      const totalEmployeesResult = await db.query.organizerMembersTable.findMany({
        where: and(
          eq(organizerMembersTable.organizerId, organizerId),
          eq(organizerMembersTable.isActive, true),
        ),
        with: {
          role: {
            columns: {
              name: true,
            },
          },
        },
      });

      // Filter to include members with payroll enabled
      const payrollEmployees = totalEmployeesResult.filter((member) => {
        // Check if member has payroll enabled in their stats
        return member.stats && member.stats.isPayrollEnabled === true;
      });

      // Get verified employees (those with Stripe accounts)
      const verifiedEmployees = payrollEmployees.filter((emp) => emp.isStripeOnboarded);

      // Get pending verifications
      const pendingVerifications = payrollEmployees.filter((emp) => !emp.isStripeOnboarded);

      // Get total paid this month (simplified - you might want to add date filtering)
      const [totalPaidThisMonthResult] = await db
        .select({
          total: sql<string>`COALESCE(SUM(${payrollTransactionsTable.amount}), 0)`,
        })
        .from(payrollTransactionsTable)
        .where(
          and(
            eq(payrollTransactionsTable.organizerId, organizerId),
            eq(payrollTransactionsTable.status, PayrollTransactionStatus.SUCCESS),
            sql`${payrollTransactionsTable.createdAt} >= date_trunc('month', CURRENT_DATE)`,
          ),
        );

      // Get total paid this year
      const [totalPaidThisYearResult] = await db
        .select({
          total: sql<string>`COALESCE(SUM(${payrollTransactionsTable.amount}), 0)`,
        })
        .from(payrollTransactionsTable)
        .where(
          and(
            eq(payrollTransactionsTable.organizerId, organizerId),
            eq(payrollTransactionsTable.status, PayrollTransactionStatus.SUCCESS),
            sql`${payrollTransactionsTable.createdAt} >= date_trunc('year', CURRENT_DATE)`,
          ),
        );

      // Get recent transactions
      const recentTransactions = await db.query.payrollTransactionsTable.findMany({
        where: eq(payrollTransactionsTable.organizerId, organizerId),
        with: {
          member: {
            columns: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
        orderBy: [desc(payrollTransactionsTable.createdAt)],
        limit: 10,
      });

      const stats = {
        totalEmployees: payrollEmployees.length,
        verifiedEmployees: verifiedEmployees.length,
        pendingVerifications: pendingVerifications.length,
        totalPaidThisMonth: parseFloat(totalPaidThisMonthResult.total || "0"),
        totalPaidThisYear: parseFloat(totalPaidThisYearResult.total || "0"),
        recentTransactions,
      };

      logger.info(`Retrieved payroll dashboard stats for organizer ${organizerId}`, {
        module: "payroll",
        action: "service:getPayrollDashboardStats",
        organizerId,
        stats: {
          totalEmployees: stats.totalEmployees,
          verifiedEmployees: stats.verifiedEmployees,
          pendingVerifications: stats.pendingVerifications,
        },
      });

      return stats;
    } catch (error) {
      logger.error("Error retrieving payroll dashboard stats:", {
        module: "payroll",
        action: "service:getPayrollDashboardStats",
        organizerId,
        error: error,
      });
      throw error;
    }
  }

  /**
   * Check if a member has payroll capabilities
   */
  export async function hasPayrollCapabilities(
    organizerId: string,
    memberId: string,
  ): Promise<boolean> {
    try {
      const member = await db.query.organizerMembersTable.findFirst({
        where: and(
          eq(organizerMembersTable.id, memberId),
          eq(organizerMembersTable.organizerId, organizerId),
          eq(organizerMembersTable.isActive, true),
        ),
        with: {
          role: {
            columns: {
              name: true,
            },
          },
        },
      });

      return member?.stats?.isPayrollEnabled === true;
    } catch (error) {
      logger.error("Error checking payroll capabilities:", {
        module: "payroll",
        action: "service:hasPayrollCapabilities",
        organizerId,
        memberId,
        error: error,
      });
      return false;
    }
  }

  /**
   * Generate a unique batch ID for grouping payments
   */
  export function generateBatchId(): string {
    return uuidv4();
  }
}
