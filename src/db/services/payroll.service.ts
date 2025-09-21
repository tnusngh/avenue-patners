import { db } from "@/db/connection";
import {
  organizerMembersTable,
  payrollTransactionsTable,
  PayrollTransactionStatus,
  type NewPayrollTransaction,
  type PayrollTransaction,
  type UpdatePayrollTransaction,
  type OrganizerMember,
  type MemberStats,
} from "@/db/schema";
import { eq, and, desc, sql, count } from "drizzle-orm";
import logger from "@/lib/logger";
import { v4 as uuidv4 } from "uuid";

export namespace PayrollService {
  /**
   * Get all payroll-enabled members for an organizer
   */
  export async function getPayrollEmployees(organizerId: string): Promise<OrganizerMember[]> {
    try {
      const members = await db.query.organizerMembersTable.findMany({
        where: and(
          eq(organizerMembersTable.organizerId, organizerId),
          eq(organizerMembersTable.isActive, true),
          sql`${organizerMembersTable.stats}->>'isPayrollEnabled' = 'true'`,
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

      logger.info(`Retrieved ${members.length} payroll employees for organizer ${organizerId}`, {
        module: "payroll",
        action: "service:getPayrollEmployees",
        organizerId,
        count: members.length,
      });

      return members;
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

      // Update member stats to enable payroll
      const currentStats = (member.stats || {}) as MemberStats;
      const updatedStats: MemberStats = {
        ...currentStats,
        payrollType: "custom",
        isPayrollEnabled: true,
      };

      const [updatedMember] = await db
        .update(organizerMembersTable)
        .set({
          stats: updatedStats,
          updatedAt: new Date(),
        })
        .where(eq(organizerMembersTable.id, memberId))
        .returning();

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

      // Update member stats to disable payroll
      const currentStats = (member.stats || {}) as MemberStats;
      const updatedStats: MemberStats = {
        ...currentStats,
        isPayrollEnabled: false,
      };

      const [updatedMember] = await db
        .update(organizerMembersTable)
        .set({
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
      // Get total payroll employees
      const [totalEmployeesResult] = await db
        .select({ count: count() })
        .from(organizerMembersTable)
        .where(
          and(
            eq(organizerMembersTable.organizerId, organizerId),
            eq(organizerMembersTable.isActive, true),
            sql`${organizerMembersTable.stats}->>'isPayrollEnabled' = 'true'`,
          ),
        );

      // Get verified employees (those with Stripe accounts)
      const [verifiedEmployeesResult] = await db
        .select({ count: count() })
        .from(organizerMembersTable)
        .where(
          and(
            eq(organizerMembersTable.organizerId, organizerId),
            eq(organizerMembersTable.isActive, true),
            eq(organizerMembersTable.isStripeOnboarded, true),
            sql`${organizerMembersTable.stats}->>'isPayrollEnabled' = 'true'`,
          ),
        );

      // Get pending verifications
      const [pendingVerificationsResult] = await db
        .select({ count: count() })
        .from(organizerMembersTable)
        .where(
          and(
            eq(organizerMembersTable.organizerId, organizerId),
            eq(organizerMembersTable.isActive, true),
            eq(organizerMembersTable.isStripeOnboarded, false),
            sql`${organizerMembersTable.stats}->>'isPayrollEnabled' = 'true'`,
          ),
        );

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
        totalEmployees: totalEmployeesResult.count,
        verifiedEmployees: verifiedEmployeesResult.count,
        pendingVerifications: pendingVerificationsResult.count,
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
   * Generate a unique batch ID for grouping payments
   */
  export function generateBatchId(): string {
    return uuidv4();
  }
}
