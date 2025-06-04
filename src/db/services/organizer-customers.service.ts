import { organizerCustomersTable } from "@/db/schema";
import logger from "@/lib/logger";
import { db } from "@/db/connection";
import { and, eq } from "drizzle-orm";

export namespace OrganizerCustomersService {
  /**
   * Create a new organizer customer in db
   *
   * If there is an existing customer, then this function will increase the number of tickets bought by the customer
   * and return the existing customer.
   *
   * @param payload data to create organizer customer
   */
  export async function create(payload: {
    customerId: string;
    organizerId: string;
    ticketsBought: number;
  }) {
    try {
      // Check if the customer is already registered, if so, return the existing customer
      const existingCustomer = await db.query.organizerCustomersTable.findFirst({
        where: and(
          eq(organizerCustomersTable.customerId, payload.customerId),
          eq(organizerCustomersTable.organizerId, payload.organizerId),
        ),
      });

      if (existingCustomer) {
        // update the number of tickets bought by the customer
        const [updatedCustomer] = await db
          .update(organizerCustomersTable)
          .set({ ticketsBought: existingCustomer.ticketsBought + payload.ticketsBought })
          .where(
            and(
              eq(organizerCustomersTable.customerId, payload.customerId),
              eq(organizerCustomersTable.organizerId, payload.organizerId),
            ),
          )
          .returning();

        return updatedCustomer;
      }

      const [newCustomer] = await db
        .insert(organizerCustomersTable)
        .values({
          customerId: payload.customerId,
          organizerId: payload.organizerId,
          ticketsBought: payload.ticketsBought,
          isRestricted: false,
        })
        .returning();

      logger.audit("Organizer customer created", {
        module: "organizer",
        action: "service:organizerCustomersService:create",
        newCustomer,
        organizerId: payload.organizerId,
        customerId: payload.customerId,
      });

      return newCustomer;
    } catch (err) {
      logger.error("Error creating organizer customer", {
        module: "organizer",
        action: "service:organizerCustomersService:create",
        error: err,
      });

      throw err;
    }
  }
}
