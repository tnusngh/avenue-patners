import {
  type NewOrganizerCustomer,
  organizerCustomersTable,
  type DBTransaction,
  type UpdateOrganizerCustomer,
  userTable,
} from "@/db/schema";
import logger from "@/lib/logger";
import { db } from "@/db/connection";
import { and, count, eq, sql, ilike, or } from "drizzle-orm";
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
      tx?: DBTransaction;
    },
  ) {
    try {
      const queryBuilder = options?.tx ?? db;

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

      // Build where conditions
      const whereConditions = [eq(organizerCustomersTable.organizerId, organizerId)];

      // Add search conditions if searchQuery is provided
      if (options?.searchQuery?.trim()) {
        const searchQuery = decodeURIComponent(options.searchQuery.trim());

        // Search across customer fields
        const searchConditions = [
          ilike(userTable.firstName, `%${searchQuery}%`),
          ilike(userTable.lastName, `%${searchQuery}%`),
          ilike(userTable.email, `%${searchQuery}%`),
          ilike(userTable.phoneNumber, `%${searchQuery}%`),
          // Search combined full name
          ilike(
            sql`COALESCE(${userTable.firstName}, '') || ' ' || COALESCE(${userTable.lastName}, '')`,
            `%${searchQuery}%`,
          ),
        ];

        whereConditions.push(or(...searchConditions)!);
      }

      const whereClause = whereConditions.length > 1 ? and(...whereConditions) : whereConditions[0];

      const [{ count: totalCustomers }] = await db
        .select({ count: count() })
        .from(organizerCustomersTable)
        .leftJoin(userTable, eq(organizerCustomersTable.customerId, userTable.id))
        .where(whereClause);

      // Use raw SQL query for better control over ordering with relations
      const customers = await db
        .select({
          id: organizerCustomersTable.id,
          customerId: organizerCustomersTable.customerId,
          organizerId: organizerCustomersTable.organizerId,
          isRestricted: organizerCustomersTable.isRestricted,
          ticketsBought: organizerCustomersTable.ticketsBought,
          totalTicketAmountSpent: organizerCustomersTable.totalTicketAmountSpent,
          lastBoughtAt: organizerCustomersTable.lastBoughtAt,
          createdAt: organizerCustomersTable.createdAt,
          updatedAt: organizerCustomersTable.updatedAt,
          customer: {
            id: userTable.id,
            firstName: userTable.firstName,
            lastName: userTable.lastName,
            phoneNumber: userTable.phoneNumber,
            email: userTable.email,
          },
        })
        .from(organizerCustomersTable)
        .leftJoin(userTable, eq(organizerCustomersTable.customerId, userTable.id))
        .where(whereClause)
        .orderBy(
          sql`COALESCE(${userTable.firstName}, '') || ' ' || COALESCE(${userTable.lastName}, '')`,
        )
        .offset(offset)
        .limit(options.limit);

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
        searchQuery: options?.searchQuery,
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
   * @param options extra options for transaction
   */
  export async function update(
    customerId: string,
    organizerId: string,
    payload: UpdateOrganizerCustomer,
    options?: {
      tx: DBTransaction;
    },
  ) {
    const queryBuilder = options?.tx ?? db;
    try {
      const [updatedCustomer] = await queryBuilder
        .update(organizerCustomersTable)
        .set({
          isRestricted: payload.isRestricted,
          lastBoughtAt: payload.lastBoughtAt,
          ticketsBought: payload.ticketsBought,
          totalTicketAmountSpent: payload.totalTicketAmountSpent,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(organizerCustomersTable.customerId, customerId),
            eq(organizerCustomersTable.organizerId, organizerId),
          ),
        )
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
