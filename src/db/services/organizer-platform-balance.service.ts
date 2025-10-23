import { OrganizerService } from "./organizer.service";
import logger from "@/lib/logger";

/**
 * Service for managing organizer's platform balance
 * Uses the existing organizers.stats.platformBalance field
 * Much simpler than a separate table!
 */
export class OrganizerPlatformBalanceService {
  /**
   * Get organizer's platform balance from stats
   */
  static async getBalance(organizerId: string): Promise<number> {
    const organizer = await OrganizerService.getById(organizerId);
    return organizer?.stats?.platformBalance ?? 0;
  }

  /**
   * Get full balance details with organizer info
   */
  static async getBalanceRecord(organizerId: string) {
    const organizer = await OrganizerService.getById(organizerId);
    if (!organizer) {
      throw new Error(`Organizer not found: ${organizerId}`);
    }

    return {
      balance: organizer.stats?.platformBalance ?? 0,
      currency: organizer.currency || "USD",
      organizerId: organizer.id,
      updatedAt: organizer.updatedAt,
    };
  }

  /**
   * Add funds to organizer's platform balance (from topup)
   * Uses atomic increment to prevent race conditions
   */
  static async addFunds(
    organizerId: string,
    amount: number,
    description?: string,
  ): Promise<number> {
    // Use atomic increment from OrganizerService
    const updated = await OrganizerService.incrementStat(organizerId, "platformBalance", amount);

    logger.audit("Added funds to organizer platform balance", {
      module: "organizer",
      action: "service:addFunds",
      organizerId,
      amount,
      newBalance: updated.stats?.platformBalance ?? 0,
      description,
    });

    return updated.stats?.platformBalance ?? 0;
  }

  /**
   * Deduct funds from organizer's platform balance (for payroll)
   * Uses atomic decrement to prevent race conditions
   */
  static async deductFunds(
    organizerId: string,
    amount: number,
    description?: string,
  ): Promise<number> {
    // Check balance first
    const currentBalance = await this.getBalance(organizerId);

    if (currentBalance < amount) {
      throw new Error(
        `Insufficient platform balance. Required: ${amount}, Available: ${currentBalance}`,
      );
    }

    // Use atomic increment with negative value to deduct
    const updated = await OrganizerService.incrementStat(organizerId, "platformBalance", -amount);

    logger.audit("Deducted funds from organizer platform balance", {
      module: "organizer",
      action: "service:deductFunds",
      organizerId,
      amount,
      newBalance: updated.stats?.platformBalance ?? 0,
      description,
    });

    return updated.stats?.platformBalance ?? 0;
  }

  /**
   * Check if organizer has sufficient balance
   */
  static async hasSufficientBalance(organizerId: string, amount: number): Promise<boolean> {
    const balance = await this.getBalance(organizerId);
    return balance >= amount;
  }
}
