import {
  type NewOrganizerCustomer,
  organizerCustomersTable,
  type DBTransaction,
  type UpdateOrganizerCustomer,
  userTable,
  OrganizerCustomerType,
} from "@/db/schema";
import logger from "@/lib/logger";
import { db } from "@/db/connection";
import { and, count, eq, sql, ilike, or } from "drizzle-orm";
import { UserService } from "./user.service";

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
          firstName: payload.firstName,
          lastName: payload.lastName,
          email: payload.email,
          phone: payload.phone,
          type: payload.type,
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
    options?: {
      serialize?: boolean;
      page?: number;
      limit?: number;
      searchQuery?: string;
      sortBy?: "name" | "contactsCount" | "subscribedCount" | "createdAt";
      sortOrder?: "asc" | "desc";
    },
  ) {
    try {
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
          firstName: organizerCustomersTable.firstName,
          lastName: organizerCustomersTable.lastName,
          email: organizerCustomersTable.email,
          phone: organizerCustomersTable.phone,
          type: organizerCustomersTable.type,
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
          (() => {
            const sortBy = options?.sortBy || "name";
            const sortOrder = options?.sortOrder || "asc";

            // Log the sorting parameters for debugging
            logger.info("Applying sorting to organizer customers", {
              module: "organizer-customers",
              action: "service:getByOrganizerId:sorting",
              sortBy,
              sortOrder,
            });

            // Map sortBy to actual sorting logic
            switch (sortBy) {
              case "name":
                return sortOrder === "asc"
                  ? sql`COALESCE(${userTable.firstName}, '') || ' ' || COALESCE(${userTable.lastName}, '')`
                  : sql`COALESCE(${userTable.firstName}, '') || ' ' || COALESCE(${userTable.lastName}, '') DESC`;
              case "contactsCount":
                return sortOrder === "asc"
                  ? organizerCustomersTable.ticketsBought
                  : sql`${organizerCustomersTable.ticketsBought} DESC`;
              case "subscribedCount":
                // For now, we'll use ticketsBought as a proxy for subscription count
                // You might want to add a separate field for this
                return sortOrder === "asc"
                  ? organizerCustomersTable.ticketsBought
                  : sql`${organizerCustomersTable.ticketsBought} DESC`;
              case "createdAt":
                return sortOrder === "asc"
                  ? organizerCustomersTable.createdAt
                  : sql`${organizerCustomersTable.createdAt} DESC`;
              default:
                return sql`COALESCE(${userTable.firstName}, '') || ' ' || COALESCE(${userTable.lastName}, '')`;
            }
          })(),
        )
        .offset(options?.page && options?.limit ? (options.page - 1) * options.limit : 0)
        .limit(options?.limit ?? totalCustomers);

      const transformedCustomers = customers.map((customer) => ({
        ...{
          ...customer,
        },
        ...(options?.serialize
          ? {
              ...customer.customer,
              firstName: customer.customer?.firstName ?? customer.firstName,
              // if customer has first name but no last name, then only show first name and not last name from organizer customer
              lastName: customer?.customer?.firstName
                ? customer?.customer?.lastName
                : customer?.lastName,
              email: customer.customer?.email ?? customer.email,
              phone: customer.customer?.phoneNumber ?? customer.phone,
              type: customer.type,
              customer: undefined,
            }
          : undefined),
      }));

      return {
        customers: transformedCustomers,
        pagination: {
          page: options?.page,
          limit: options?.limit,
          totalPages: options?.limit ? Math.ceil(totalCustomers / options.limit) : 1,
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
   * Get organizer customer by phone number and organizer id
   * @param phone phone number of the customer
   * @param organizerId id of the organizer
   */
  export async function getByPhoneAndOrganizerId(phone: string, organizerId: string) {
    try {
      return await db.query.organizerCustomersTable.findFirst({
        where: and(
          eq(organizerCustomersTable.phone, phone),
          eq(organizerCustomersTable.organizerId, organizerId),
        ),
      });
    } catch (err) {
      logger.error("Error getting organizer customer by phone and organizer", {
        module: "organizer",
        action: "service:organizerCustomersService:getByPhoneAndOrganizerId",
        error: err,
        phone: phone,
        organizerId: organizerId,
      });
    }
  }

  /**
   * Get organizer customer by email and organizer id
   * @param email email of the customer
   * @param organizerId id of the organizer
   */
  export async function getByEmailAndOrganizerId(email: string, organizerId: string) {
    try {
      return await db.query.organizerCustomersTable.findFirst({
        where: and(
          eq(organizerCustomersTable.email, email),
          eq(organizerCustomersTable.organizerId, organizerId),
        ),
      });
    } catch (err) {
      logger.error("Error getting organizer customer by email and organizer", {
        module: "organizer",
        action: "service:organizerCustomersService:getByEmailAndOrganizerId",
        error: err,
        email: email,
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

  /**
   * Create or link organizer customer from contact list contact
   * This method ensures uniqueness based on phone number and email
   * If customer with same phone or email exists, it returns existing customer
   * If no existing customer, creates organizer customer with appropriate type:
   * - USER: when linking to existing user
   * - IMPORTED: when creating without user link
   *
   * @param contact contact data from contact list
   * @param organizerId id of the organizer
   * @param options extra options to configure a query
   */
  export async function createOrLinkFromContact(
    contact: {
      firstName: string;
      lastName?: string | null;
      email?: string | null;
      phone?: string | null;
    },
    organizerId: string,
    options?: {
      tx?: DBTransaction;
    },
  ) {
    try {
      const queryBuilder = options?.tx ?? db;
      let existingUser = null;
      let existingOrganizerCustomer = null;

      // First check if an organizer customer with the same phone already exists for this organizer
      if (contact.phone) {
        const existingOrganizerCustomerByPhone = await getByPhoneAndOrganizerId(
          contact.phone,
          organizerId,
        );
        if (existingOrganizerCustomerByPhone) {
          return existingOrganizerCustomerByPhone;
        }
      }

      // Check if an organizer customer with the same email already exists for this organizer
      if (contact.email) {
        const existingOrganizerCustomerByEmail = await getByEmailAndOrganizerId(
          contact.email,
          organizerId,
        );
        if (existingOrganizerCustomerByEmail) {
          return existingOrganizerCustomerByEmail;
        }
      }

      // Only try to find existing user by phone number (not email)
      if (contact.phone) {
        existingUser = await UserService.getByPhoneNumber(contact.phone);
      }

      // If user exists, check if they're already an organizer customer
      if (existingUser) {
        existingOrganizerCustomer = await getByCustomerAndOrganizerId(existingUser.id, organizerId);

        // If they're already an organizer customer, return existing
        if (existingOrganizerCustomer) {
          return existingOrganizerCustomer;
        }
      }

      // Create organizer customer with appropriate type
      // If user exists, link to them with type CUSTOMER; if not, create without user link with type IMPORTED
      const [newOrganizerCustomer] = await queryBuilder
        .insert(organizerCustomersTable)
        .values({
          customerId: existingUser?.id ?? null,
          organizerId: organizerId,
          firstName: contact.firstName,
          lastName: contact.lastName ?? null,
          email: contact.email ?? null,
          phone: contact.phone ?? null,
          type: existingUser ? OrganizerCustomerType.USER : OrganizerCustomerType.IMPORTED,
          ticketsBought: 0,
          totalTicketAmountSpent: 0,
          isRestricted: false,
        })
        .returning();

      logger.audit("Organizer customer created from contact", {
        module: "organizer",
        action: "service:organizerCustomersService:createOrLinkFromContact",
        newOrganizerCustomer,
        organizerId,
        customerId: existingUser?.id ?? null,
        contact,
      });

      return newOrganizerCustomer;
    } catch (err) {
      logger.error("Error creating or linking organizer customer from contact", {
        module: "organizer",
        action: "service:organizerCustomersService:createOrLinkFromContact",
        error: err,
        contact,
        organizerId,
      });

      throw err;
    }
  }
}
