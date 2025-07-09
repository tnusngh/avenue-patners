import type { drizzle } from "drizzle-orm/postgres-js";
import { permissionsTable } from "@/db/schema/common/permissions.db";
import logger from "@/lib/logger";

export const defaultPermissions = [
  // System Permissions
  { key: "system.admin", label: "System Administration" },
  
  // Event Management
  { key: "events.create", label: "Create Events" },
  { key: "events.read", label: "View Events" },
  { key: "events.update", label: "Update Events" },
  { key: "events.delete", label: "Delete Events" },
  { key: "events.checkin", label: "Check-in Attendees" },
  
  // Event Categories
  { key: "events.categories.create", label: "Create Event Categories" },
  { key: "events.categories.update", label: "Update Event Categories" },
  { key: "events.categories.delete", label: "Delete Event Categories" },
  
  // Ticket Management
  { key: "events.tickets.read", label: "View Tickets" },
  { key: "events.tickets.update", label: "Update Ticket Quantities" },
  { key: "events.tickets.comp", label: "Issue Complimentary Tickets" },
  
  // Promo Codes
  { key: "events.promos.create", label: "Create Promo Codes" },
  { key: "events.promos.read", label: "View Promo Codes" },
  { key: "events.promos.update", label: "Update Promo Codes" },
  { key: "events.promos.delete", label: "Delete Promo Codes" },
  
  // Sales & Financial Data
  { key: "sales.read", label: "View Sales Data" },
  { key: "payments.payouts", label: "View Payouts" },
  { key: "payments.simulate", label: "Simulate Payments" },
  
  // Analytics
  { key: "analytics.read", label: "View Analytics" },
  
  // Customer Management
  { key: "customers.read", label: "View Customers" },
  { key: "customers.restrict", label: "Restrict Customers" },
  
  // Organizer Profile
  { key: "organizer.profile.read", label: "View Organizer Profile" },
  { key: "organizer.profile.update", label: "Update Organizer Profile" },
  { key: "organizer.stats.read", label: "View Organizer Statistics" },
  
  // Team Management (Already implemented)
  { key: "team.manage", label: "Manage Team Members" },
  { key: "team.roles.manage", label: "Manage Roles" },
  { key: "team.permissions.view", label: "View Permissions" },
  
  // Upload Management
  { key: "uploads.create", label: "Upload Files" },
  
  // Legacy/Backward Compatibility Permissions
  { key: "event:create", label: "Create Events (Legacy)" },
  { key: "event:view", label: "View Events (Legacy)" },
  { key: "event:edit", label: "Edit Events (Legacy)" },
  { key: "event:delete", label: "Delete Events (Legacy)" },
  { key: "ticket:checkin", label: "Check-in Tickets (Legacy)" },
  { key: "finance:view", label: "View Financial Data (Legacy)" },
  { key: "analytics:view", label: "View Analytics (Legacy)" },
];

export async function seedPermissions(db: ReturnType<typeof drizzle>) {
  logger.info("Seeding permissions", { 
    module: "system", 
    count: defaultPermissions.length 
  });
  
  try {
    // Insert permissions, ignore duplicates
    for (const permission of defaultPermissions) {
      await db
        .insert(permissionsTable)
        .values(permission)
        .onConflictDoNothing();
    }
    
    logger.info("Successfully seeded permissions", { 
      module: "system",
      count: defaultPermissions.length 
    });
  } catch (error) {
    logger.error("Error seeding permissions", { 
      module: "system",
      error: error instanceof Error ? error.message : String(error) 
    });
    throw error;
  }
}
