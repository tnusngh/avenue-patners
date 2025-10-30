import { db } from "@/db/connection";
import {
  organizerMembersTable,
  payrollTransactionsTable,
  PayrollTransactionStatus,
  type NewPayrollTransaction,
  type PayrollTransaction,
  type UpdatePayrollTransaction,
  type OrganizerMember,
} from "@/db/schema";
import { eq, and, desc, sql, isNull, isNotNull } from "drizzle-orm";
import logger from "@/lib/logger";
import { v4 as uuidv4 } from "uuid";

export namespace PayrollService {
  /**
   * Get all payroll employees for an organizer (members with isPayrollMember enabled)
   */
  export async function getPayrollEmployees(
    organizerId: string,
    options: {
      filter?: "active" | "archived" | "deleted" | "all";
    } = {},
  ): Promise<OrganizerMember[]> {
    try {
      const { filter = "active" } = options;

      // Build where conditions based on filter
      const whereConditions = [
        eq(organizerMembersTable.organizerId, organizerId),
        eq(organizerMembersTable.isActive, true),
        eq(organizerMembersTable.isPayrollMember, true),
      ];

      // Apply filter-specific conditions
      // Note: isPayrollMember = true is already in base conditions
      if (filter === "active") {
        // Active: payroll members who are enabled and not deleted
        whereConditions.push(eq(organizerMembersTable.isPayrollEnabled, true));
        whereConditions.push(isNull(organizerMembersTable.deletedAt));
      } else if (filter === "archived") {
        // Archived: payroll members who are disabled but not deleted
        whereConditions.push(eq(organizerMembersTable.isPayrollEnabled, false));
        whereConditions.push(isNull(organizerMembersTable.deletedAt));
      } else if (filter === "deleted") {
        // Deleted: payroll members with deletedAt timestamp
        whereConditions.push(isNotNull(organizerMembersTable.deletedAt));
      } else if (filter === "all") {
        // All: all non-deleted payroll members (both enabled and disabled)
        whereConditions.push(isNull(organizerMembersTable.deletedAt));
      }

      const members = await db.query.organizerMembersTable.findMany({
        where: and(...whereConditions),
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
   * Get a specific payroll employee by ID for an organizer
   */
  export async function getPayrollEmployeeById(
    organizerId: string,
    memberId: string,
  ): Promise<OrganizerMember | null> {
    try {
      const member = await db.query.organizerMembersTable.findFirst({
        where: and(
          eq(organizerMembersTable.id, memberId),
          eq(organizerMembersTable.organizerId, organizerId),
          eq(organizerMembersTable.isActive, true),
          eq(organizerMembersTable.isPayrollMember, true),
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
      });

      return member || null;
    } catch (error) {
      logger.error("Error retrieving payroll employee by ID:", {
        module: "payroll",
        action: "service:getPayrollEmployeeById",
        organizerId,
        memberId,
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
          eq(organizerMembersTable.isPayrollMember, true),
        ),
      });

      if (!member) {
        throw new Error("Member not found or not active");
      }

      // Enable payroll for the member
      const [updatedMember] = await db
        .update(organizerMembersTable)
        .set({
          isPayrollEnabled: true,
          updatedAt: new Date(),
        })
        .where(eq(organizerMembersTable.id, memberId))
        .returning();

      logger.audit(`Enabled payroll for member ${memberId}`, {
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
          eq(organizerMembersTable.isPayrollMember, true),
        ),
      });

      if (!member) {
        throw new Error("Member not found or not active");
      }

      // Toggle payroll status for the member
      const newPayrollStatus = !member.isPayrollEnabled;
      const [updatedMember] = await db
        .update(organizerMembersTable)
        .set({
          isPayrollEnabled: newPayrollStatus,
          updatedAt: new Date(),
        })
        .where(eq(organizerMembersTable.id, memberId))
        .returning();

      logger.audit(`${newPayrollStatus ? "Enabled" : "Disabled"} payroll for member ${memberId}`, {
        module: "payroll",
        action: "service:disablePayrollForMember",
        organizerId,
        memberId,
        newStatus: newPayrollStatus,
      });

      return updatedMember;
    } catch (error) {
      logger.error("Error toggling payroll for member:", {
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

      logger.audit(`Created payroll transaction ${newTransaction.id}`, {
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
   * Get all payroll transactions for an organizer
   */
  export async function getAllPayrollTransactions(
    organizerId: string,
    options: {
      status?: PayrollTransactionStatus;
      memberId?: string;
      limit?: number;
      offset?: number;
      fromDate?: Date;
      toDate?: Date;
    } = {},
  ): Promise<
    (PayrollTransaction & {
      member: {
        id: string;
        firstName: string | null;
        lastName: string | null;
        email: string | null;
      } | null;
    })[]
  > {
    try {
      const { status, memberId, fromDate, toDate } = options;

      const whereConditions = [eq(payrollTransactionsTable.organizerId, organizerId)];

      if (status) {
        whereConditions.push(eq(payrollTransactionsTable.status, status));
      }

      if (memberId) {
        whereConditions.push(eq(payrollTransactionsTable.memberId, memberId));
      }

      if (fromDate) {
        whereConditions.push(sql`${payrollTransactionsTable.createdAt} >= ${fromDate}`);
      }

      if (toDate) {
        // Add one day to toDate to include the entire day
        const endDate = new Date(toDate);
        endDate.setDate(endDate.getDate() + 1);
        whereConditions.push(sql`${payrollTransactionsTable.createdAt} < ${endDate}`);
      }

      const transactions = await db.query.payrollTransactionsTable.findMany({
        where: and(...whereConditions),
        with: {
          member: {
            columns: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
            },
          },
        },
        orderBy: [desc(payrollTransactionsTable.createdAt)],
        limit: options.limit || undefined,
        offset: options.offset || undefined,
      });

      return transactions;
    } catch (error) {
      logger.error("Error retrieving all payroll transactions:", {
        module: "payroll",
        action: "service:getAllPayrollTransactions",
        organizerId,
        error: error,
      });
      throw error;
    }
  }

  /**
   * Get payroll transactions for a specific member
   */
  export async function getPayrollTransactionByMemberId(
    organizerId: string,
    memberId: string,
    options: {
      status?: PayrollTransactionStatus;
      limit?: number;
      offset?: number;
    } = {},
  ): Promise<PayrollTransaction[]> {
    try {
      const { status } = options;

      const whereConditions = [
        eq(payrollTransactionsTable.organizerId, organizerId),
        eq(payrollTransactionsTable.memberId, memberId),
      ];

      if (status) {
        whereConditions.push(eq(payrollTransactionsTable.status, status));
      }

      const transactions = await db.query.payrollTransactionsTable.findMany({
        where: and(...whereConditions),
        with: {
          member: {
            columns: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
            },
          },
        },
        orderBy: [desc(payrollTransactionsTable.createdAt)],
        limit: options.limit || undefined,
        offset: options.offset || undefined,
      });

      return transactions;
    } catch (error) {
      logger.error("Error retrieving payroll transactions by member ID:", {
        module: "payroll",
        action: "service:getPayrollTransactionByMemberId",
        organizerId,
        memberId,
        error: error,
      });
      throw error;
    }
  }

  /**
   * Get payroll transactions by date range for trend analysis
   * Only returns successful transactions
   */
  export async function getPayrollTransactionsByDateRange(
    organizerId: string,
    options: {
      fromDate: Date;
      toDate: Date;
    },
  ): Promise<
    {
      id: string;
      amount: string;
      currency: string;
      status: PayrollTransactionStatus;
      createdAt: Date;
      processedAt: Date | null;
    }[]
  > {
    try {
      const { fromDate, toDate } = options;

      const transactions = await db.query.payrollTransactionsTable.findMany({
        where: and(
          eq(payrollTransactionsTable.organizerId, organizerId),
          eq(payrollTransactionsTable.status, PayrollTransactionStatus.SUCCESS),
          sql`${payrollTransactionsTable.createdAt} >= ${fromDate}`,
          sql`${payrollTransactionsTable.createdAt} < ${toDate}`,
        ),
        columns: {
          id: true,
          amount: true,
          currency: true,
          status: true,
          createdAt: true,
          processedAt: true,
        },
        orderBy: [desc(payrollTransactionsTable.createdAt)],
      });

      return transactions;
    } catch (error) {
      logger.error("Error retrieving payroll transactions by date range:", {
        module: "payroll",
        action: "service:getPayrollTransactionsByDateRange",
        organizerId,
        error: error,
      });
      throw error;
    }
  }

  /**
   * Get payroll dashboard stats for an organizer
   */
  export async function getPayrollDashboardStats(
    organizerId: string,
    options: {
      fromDate?: Date;
      toDate?: Date;
    } = {},
  ) {
    try {
      const { fromDate, toDate } = options;

      // Get employee counts using SQL aggregation
      const [employeeCounts] = await db
        .select({
          totalEmployees: sql<number>`COUNT(*) FILTER (WHERE ${organizerMembersTable.isPayrollEnabled} = true)`,
          verifiedEmployees: sql<number>`COUNT(*) FILTER (WHERE ${organizerMembersTable.isPayrollEnabled} = true AND ${organizerMembersTable.isStripeOnboarded} = true)`,
          pendingVerifications: sql<number>`COUNT(*) FILTER (WHERE ${organizerMembersTable.isPayrollEnabled} = true AND ${organizerMembersTable.isStripeOnboarded} = false)`,
        })
        .from(organizerMembersTable)
        .where(
          and(
            eq(organizerMembersTable.organizerId, organizerId),
            eq(organizerMembersTable.isActive, true),
          ),
        );

      // Build date conditions for financial queries
      const financialConditions = [
        eq(payrollTransactionsTable.organizerId, organizerId),
        eq(payrollTransactionsTable.status, PayrollTransactionStatus.SUCCESS),
        // Exclude top-up rows (they have no memberId)
        isNotNull(payrollTransactionsTable.memberId),
      ];

      if (fromDate) {
        financialConditions.push(sql`${payrollTransactionsTable.createdAt} >= ${fromDate}`);
      } else {
        // Default to this month if no fromDate provided
        financialConditions.push(
          sql`${payrollTransactionsTable.createdAt} >= date_trunc('month', CURRENT_DATE)`,
        );
      }

      if (toDate) {
        // Add one day to toDate to include the entire day
        const endDate = new Date(toDate);
        endDate.setDate(endDate.getDate() + 1);
        financialConditions.push(sql`${payrollTransactionsTable.createdAt} < ${endDate}`);
      }

      // Get total paid in the specified period (or this month by default)
      const [totalPaidThisMonthResult] = await db
        .select({
          total: sql<string>`COALESCE(SUM(${payrollTransactionsTable.amount}), 0)`,
        })
        .from(payrollTransactionsTable)
        .where(and(...financialConditions));

      // Get total paid this year (always year to date, not affected by date filter)
      const [totalPaidThisYearResult] = await db
        .select({
          total: sql<string>`COALESCE(SUM(${payrollTransactionsTable.amount}), 0)`,
        })
        .from(payrollTransactionsTable)
        .where(
          and(
            eq(payrollTransactionsTable.organizerId, organizerId),
            eq(payrollTransactionsTable.status, PayrollTransactionStatus.SUCCESS),
            // Exclude top-ups from yearly totals as well
            isNotNull(payrollTransactionsTable.memberId),
            sql`${payrollTransactionsTable.createdAt} >= date_trunc('year', CURRENT_DATE)`,
          ),
        );

      // Build conditions for recent transactions (now all in payroll_transactions)
      const recentTransactionsConditions = [eq(payrollTransactionsTable.organizerId, organizerId)];

      if (fromDate) {
        recentTransactionsConditions.push(
          sql`${payrollTransactionsTable.createdAt} >= ${fromDate}`,
        );
      }

      if (toDate) {
        const endDate = new Date(toDate);
        endDate.setDate(endDate.getDate() + 1);
        recentTransactionsConditions.push(sql`${payrollTransactionsTable.createdAt} < ${endDate}`);
      }

      // Get recent transactions (both payroll and topups are now in payroll_transactions)
      const recentTransactions = await db.query.payrollTransactionsTable.findMany({
        where: and(...recentTransactionsConditions),
        with: {
          member: {
            columns: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
            },
          },
        },
        orderBy: [desc(payrollTransactionsTable.createdAt)],
        limit: 10,
      });

      const stats = {
        totalEmployees: employeeCounts.totalEmployees,
        verifiedEmployees: employeeCounts.verifiedEmployees,
        pendingVerifications: employeeCounts.pendingVerifications,
        totalPaidThisMonth: parseFloat(totalPaidThisMonthResult.total || "0"),
        totalPaidThisYear: parseFloat(totalPaidThisYearResult.total || "0"),
        recentTransactions,
      };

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
          eq(organizerMembersTable.isPayrollMember, true),
        ),
        with: {
          role: {
            columns: {
              name: true,
            },
          },
        },
      });

      return member?.isPayrollEnabled === true;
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
   * Update a payroll employee's information
   */
  export async function updatePayrollEmployee(
    organizerId: string,
    memberId: string,
    updates: Partial<OrganizerMember>,
  ): Promise<OrganizerMember> {
    try {
      // First verify the member belongs to this organizer and is a payroll member
      const member = await db.query.organizerMembersTable.findFirst({
        where: and(
          eq(organizerMembersTable.id, memberId),
          eq(organizerMembersTable.organizerId, organizerId),
          eq(organizerMembersTable.isActive, true),
          eq(organizerMembersTable.isPayrollMember, true),
          isNull(organizerMembersTable.deletedAt),
        ),
      });

      if (!member) {
        throw new Error("Payroll employee not found or not active");
      }

      // Update the member record
      const [updatedMember] = await db
        .update(organizerMembersTable)
        .set({
          ...updates,
          updatedAt: new Date(),
        })
        .where(eq(organizerMembersTable.id, memberId))
        .returning();

      logger.audit(`Updated payroll employee ${memberId}`, {
        module: "payroll",
        action: "service:updatePayrollEmployee",
        organizerId,
        memberId,
        updates: Object.keys(updates),
      });

      return updatedMember;
    } catch (error) {
      logger.error("Error updating payroll employee:", {
        module: "payroll",
        action: "service:updatePayrollEmployee",
        organizerId,
        memberId,
        error: error,
      });
      throw error;
    }
  }

  /**
   * Atomically increment the total payout paid amount for a payroll employee
   * This prevents race conditions when multiple payments are processed simultaneously
   */
  export async function incrementTotalPayoutPaidAmount(
    organizerId: string,
    memberId: string,
    incrementBy: number,
  ): Promise<OrganizerMember> {
    try {
      // Atomically increment the totalPayoutPaidAmount
      const [updatedMember] = await db
        .update(organizerMembersTable)
        .set({
          totalPayoutPaidAmount: sql`COALESCE(${organizerMembersTable.totalPayoutPaidAmount}, 0) + ${incrementBy}`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(organizerMembersTable.id, memberId),
            eq(organizerMembersTable.organizerId, organizerId),
            eq(organizerMembersTable.isActive, true),
            eq(organizerMembersTable.isPayrollMember, true),
            isNull(organizerMembersTable.deletedAt),
          ),
        )
        .returning();

      if (!updatedMember) {
        throw new Error("Payroll employee not found or not active");
      }

      logger.audit(`Incremented totalPayoutPaidAmount for employee ${memberId} by ${incrementBy}`, {
        module: "payroll",
        action: "service:incrementTotalPayoutPaidAmount",
        organizerId,
        memberId,
        incrementBy,
        newTotal: updatedMember.totalPayoutPaidAmount,
      });

      return updatedMember;
    } catch (error) {
      logger.error("Error incrementing totalPayoutPaidAmount:", {
        module: "payroll",
        action: "service:incrementTotalPayoutPaidAmount",
        organizerId,
        memberId,
        incrementBy,
        error: error,
      });
      throw error;
    }
  }

  /**
   * Archive a payroll employee (disable payroll without deleting)
   * Sets isPayrollEnabled to false
   */
  export async function archivePayrollEmployee(
    organizerId: string,
    memberId: string,
  ): Promise<OrganizerMember> {
    try {
      // First verify the member belongs to this organizer and is a payroll member
      const member = await db.query.organizerMembersTable.findFirst({
        where: and(
          eq(organizerMembersTable.id, memberId),
          eq(organizerMembersTable.organizerId, organizerId),
          eq(organizerMembersTable.isPayrollMember, true),
          isNull(organizerMembersTable.deletedAt),
        ),
      });

      if (!member) {
        throw new Error("Payroll employee not found or already deleted");
      }

      // Set isPayrollEnabled to false
      const [archivedMember] = await db
        .update(organizerMembersTable)
        .set({
          isPayrollEnabled: false,
          updatedAt: new Date(),
        })
        .where(eq(organizerMembersTable.id, memberId))
        .returning();

      logger.audit(`Archived payroll employee ${memberId}`, {
        module: "payroll",
        action: "service:archivePayrollEmployee",
        organizerId,
        memberId,
      });

      return archivedMember;
    } catch (error) {
      logger.error("Error archiving payroll employee:", {
        module: "payroll",
        action: "service:archivePayrollEmployee",
        organizerId,
        memberId,
        error: error,
      });
      throw error;
    }
  }

  /**
   * Delete a payroll employee (soft delete)
   * Sets deletedAt timestamp and disables payroll
   */
  export async function deletePayrollEmployee(
    organizerId: string,
    memberId: string,
  ): Promise<OrganizerMember> {
    try {
      // First verify the member belongs to this organizer and is a payroll member
      const member = await db.query.organizerMembersTable.findFirst({
        where: and(
          eq(organizerMembersTable.id, memberId),
          eq(organizerMembersTable.organizerId, organizerId),
          eq(organizerMembersTable.isPayrollMember, true),
          isNull(organizerMembersTable.deletedAt),
        ),
      });

      if (!member) {
        throw new Error("Payroll employee not found or already deleted");
      }

      // Soft delete by setting deletedAt and disabling payroll
      const [deletedMember] = await db
        .update(organizerMembersTable)
        .set({
          deletedAt: new Date(),
          isPayrollEnabled: false,
          updatedAt: new Date(),
        })
        .where(eq(organizerMembersTable.id, memberId))
        .returning();

      logger.audit(`Deleted payroll employee ${memberId}`, {
        module: "payroll",
        action: "service:deletePayrollEmployee",
        organizerId,
        memberId,
      });

      return deletedMember;
    } catch (error) {
      logger.error("Error deleting payroll employee:", {
        module: "payroll",
        action: "service:deletePayrollEmployee",
        organizerId,
        memberId,
        error: error,
      });
      throw error;
    }
  }

  /**
   * Restore a payroll employee from archived or deleted state
   * Clears deletedAt and sets isPayrollEnabled to true
   */
  export async function restorePayrollEmployee(
    organizerId: string,
    memberId: string,
  ): Promise<OrganizerMember> {
    try {
      // First verify the member belongs to this organizer and is a payroll member
      // Don't filter by deletedAt since we want to find deleted members too
      const member = await db.query.organizerMembersTable.findFirst({
        where: and(
          eq(organizerMembersTable.id, memberId),
          eq(organizerMembersTable.organizerId, organizerId),
          eq(organizerMembersTable.isPayrollMember, true),
        ),
      });

      if (!member) {
        throw new Error("Payroll employee not found");
      }

      // Restore by clearing deletedAt and enabling payroll
      const [restoredMember] = await db
        .update(organizerMembersTable)
        .set({
          deletedAt: null,
          isPayrollEnabled: true,
          updatedAt: new Date(),
        })
        .where(eq(organizerMembersTable.id, memberId))
        .returning();

      logger.audit(`Restored payroll employee ${memberId}`, {
        module: "payroll",
        action: "service:restorePayrollEmployee",
        organizerId,
        memberId,
        wasDeleted: !!member.deletedAt,
        wasArchived: !member.isPayrollEnabled,
      });

      return restoredMember;
    } catch (error) {
      logger.error("Error restoring payroll employee:", {
        module: "payroll",
        action: "service:restorePayrollEmployee",
        organizerId,
        memberId,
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
