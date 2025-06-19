import {
  type NewOrganizerCustomer,
  organizerCustomersTable,
  type Transaction,
  type UpdateOrganizerCustomer,
} from "@/db/schema";
import logger from "@/lib/logger";
import { db } from "@/db/connection";
import { and, count, eq } from "drizzle-orm";
import { undefined } from "zod";

export namespace OrganizerCustomersService {
  /**
   * Create a new organizer customer in db
   *
   * If there is an existing customer, then this function will increase the number of tickets bought by the customer
   * and return the existing customer.
   *
   * @param payload data to create organizer customer
   * @param options extra options to configure a query
   */
  export async function create(
    payload: NewOrganizerCustomer,
    options?: {
      /**
       * Transaction instance
       */
      tx?: Transaction;
    },
  ) {
    try {
      const queryBuilder = options?.tx ?? db;

      // Check if the customer is already registered, if so, return the existing customer
      const existingCustomer = await db.query.organizerCustomersTable.findFirst({
        where: and(
          eq(organizerCustomersTable.customerId, payload.customerId),
          eq(organizerCustomersTable.organizerId, payload.organizerId),
        ),
      });

      if (existingCustomer) {
        // update the number of tickets bought by the customer and total amount spent
        const [updatedCustomer] = await queryBuilder
          .update(organizerCustomersTable)
          .set({
            ticketsBought: existingCustomer.ticketsBought + payload.ticketsBought,
            totalTicketAmountSpent:
              existingCustomer.totalTicketAmountSpent + (payload.totalTicketAmountSpent || 0),
            lastBoughtAt: payload.lastBoughtAt,
          })
          .where(
            and(
              eq(organizerCustomersTable.customerId, payload.customerId),
              eq(organizerCustomersTable.organizerId, payload.organizerId),
            ),
          )
          .returning();

        return updatedCustomer;
      }

      const [newCustomer] = await queryBuilder
        .insert(organizerCustomersTable)
        .values({
          customerId: payload.customerId,
          organizerId: payload.organizerId,
          ticketsBought: payload.ticketsBought,
          lastBoughtAt: payload.lastBoughtAt,
          isRestricted: false,
          totalTicketAmountSpent: payload.totalTicketAmountSpent || 0,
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

  /**
   * Get organizer customers by organizer ID
   * @param organizerId id of the organizer
   * @param options options to filter the customers
   */
  export async function getByOrganizerId(
    organizerId: string,
    options: {
      serialize: boolean;
      page: number;
      limit: number;
      searchQuery?: string;
    } = {
      serialize: false,
      page: 1,
      limit: 10,
      searchQuery: "",
    },
  ) {
    try {
      const offset = (options?.page - 1) * options?.limit;

      const whereClause = and(eq(organizerCustomersTable.organizerId, organizerId));

      const [{ count: totalCustomers }] = await db
        .select({ count: count() })
        .from(organizerCustomersTable)
        .where(whereClause);

      const customers = await db.query.organizerCustomersTable.findMany({
        ...(options.serialize
          ? {
              columns: {
                customerId: true,
                ticketsBought: true,
                isRestricted: true,
                lastBoughtAt: true,
              },
            }
          : undefined),
        with: {
          customer: {
            ...(options.serialize
              ? { columns: { firstName: true, lastName: true, phoneNumber: true, email: true } }
              : undefined),
          },
        },
        where: whereClause,
        offset: offset,
        limit: options.limit,
      });

      const transformedCustomers = customers.map((customer) => ({
        ...customer,
        ...(options?.serialize
          ? {
              ...customer.customer,
              customer: undefined,
            }
          : undefined),
      }));

      return {
        customers: transformedCustomers,
        pagination: {
          page: options.page,
          limit: options.limit,
          totalPages: Math.ceil(totalCustomers / options.limit),
          totalItems: totalCustomers,
        },
      };
    } catch (err) {
      logger.error("Error getting organizer customers", {
        module: "organizer",
        action: "service:organizerCustomersService:getByOrganizerId",
        error: err,
        organizerId: organizerId,
      });

      throw err;
    }
  }

  /**
   * Get customer by customer and organizer id
   * @param customerId id of the customer
   * @param organizerId id of the organizer
   */
  export async function getByCustomerAndOrganizerId(customerId: string, organizerId: string) {
    try {
      return await db.query.organizerCustomersTable.findFirst({
        where: and(
          eq(organizerCustomersTable.customerId, customerId),
          eq(organizerCustomersTable.organizerId, organizerId),
        ),
      });
    } catch (err) {
      logger.error("Error getting organizer customers", {
        module: "organizer",
        action: "service:organizerCustomersService:getByCustomerAndOrganizerId",
        error: err,
        customerId: customerId,
        organizerId: organizerId,
      });
    }
  }

  /**
   * Update an organizer customer
   * @param customerId id of the customer
   * @param organizerId id of the organizer
   * @param payload update payload
   */
  export async function update(
    customerId: string,
    organizerId: string,
    payload: UpdateOrganizerCustomer,
  ) {
    try {
      const [updatedCustomer] = await db
        .update(organizerCustomersTable)
        .set({
          isRestricted: payload.isRestricted,
          lastBoughtAt: payload.lastBoughtAt,
          ticketsBought: payload.ticketsBought,
          updatedAt: new Date(),
        })
        .returning();

      logger.audit("Organizer customer updated", {
        module: "organizer",
        action: "service:organizerCustomersService:update",
        updatedCustomer,
        customerId: customerId,
        organizerId: organizerId,
        payload: payload,
      });

      return updatedCustomer;
    } catch (err) {
      logger.error("Error updating organizer customer", {
        module: "organizer",
        action: "service:organizerCustomersService:update",
        error: err,
        customerId: customerId,
        organizerId: organizerId,
        payload: payload,
      });

      throw err;
    }
  }
}
