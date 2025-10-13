import logger from "@/lib/logger";
import {
  eventTicketTransactionTable,
  type NewEventTicketTransaction,
  type UpdateEventTicketTransaction,
  eventsTable,
  eventTicketCartTable,
  eventTicketCartItemsTable,
  TicketTransactionCheckinStatus,
  type TicketTransactionType,
  TransactionStatus,
} from "@/db/schema";
import { db } from "../connection";
import { and, count, eq, gte, lte, ilike, or, sql, ne, isNull, inArray } from "drizzle-orm";
import { type DBTransaction } from "@/db/schema";

export namespace EventTicketTransactionService {
  /**
   * Creates a new event ticket transaction in db
   * @param payload data to create event ticket transaction
   * @param options extra config for the query
   * @returns created event ticket transaction
   */
  export async function create(
    payload: NewEventTicketTransaction,
    options?: {
      /**
       * Transaction instance
       */
      tx?: DBTransaction;
    },
  ) {
    logger.info("Creating event ticket transaction", {
      module: "ticket",
      action: "service:eventTicketTransaction:create",
      payload,
    });
    try {
      const queryBuilder = options?.tx ?? db;

      const [eventTicketTransaction] = await queryBuilder
        .insert(eventTicketTransactionTable)
        .values({
          saleReference: payload.saleReference,
          currency: payload.currency,
          customerId: payload.customerId,
          eventId: payload.eventId,
          transactionType: payload.transactionType,
          paymentMethod: payload.paymentMethod,
          manualSellSoldBy: payload.manualSellSoldBy,
          intentId: payload.intentId,
          organizerId: payload.organizerId,
          platformFee: payload.platformFee,
          receiptUrl: payload.receiptUrl,
          refundAmount: payload.refundAmount,
          organizerShare: payload.organizerShare,
          organizerShareWithoutPromo: payload.organizerShareWithoutPromo,
          status: payload.status,
          stripeChargeId: payload.stripeChargeId,
          cartId: payload.cartId,
          transactionAmount: payload.transactionAmount,
          stripeFee: payload.stripeFee,
          netTransactionAmount: payload.netTransactionAmount,
          customerFirstName: payload.customerFirstName,
          customerLastName: payload.customerLastName,
          customerEmail: payload.customerEmail,
          promoId: payload.promoId ?? null,
          promoCode: payload.promoCode ?? null,
          cardLastFour: payload.cardLastFour ?? null,
        })
        .returning();

      logger.audit("Event ticket transaction created", {
        module: "ticket",
        action: "service:eventTicketTransaction:create",
        eventTicketTransaction,
      });
      logger.info("Event ticket transaction created successfully", {
        module: "ticket",
        action: "service:eventTicketTransaction:create",
        id: eventTicketTransaction.id,
      });
      return eventTicketTransaction;
    } catch (err) {
      logger.error("Error creating event ticket transaction", {
        module: "ticket",
        action: "service:eventTicketTransaction:create",
        error: err,
        payload,
      });
      throw err;
    }
  }

  /**
   * Get an event ticket transaction by id
   * @param id id of event ticket transaction to get
   * @returns event ticket transaction
   */
  export async function getByIntentId(intentId: string) {
    logger.info("Getting event ticket transaction by intentId", {
      module: "ticket",
      intentId,
      action: "service:eventTicketTransaction:getByIntentId",
    });
    try {
      const [eventTicketTransaction] = await db
        .select()
        .from(eventTicketTransactionTable)
        .where(eq(eventTicketTransactionTable.intentId, intentId));
      logger.info("Fetched event ticket transaction by intentId", {
        module: "ticket",
        intentId,
        found: !!eventTicketTransaction,
        action: "service:eventTicketTransaction:getByIntentId",
      });
      return eventTicketTransaction ?? null;
    } catch (err) {
      logger.error("Error getting event ticket transaction", {
        module: "ticket",
        action: "service:eventTicketTransaction:getByIntentId",
        error: err,
        intentId,
      });
      throw err;
    }
  }

  export async function getByCustomerId(
    customerId: string,
    options?: {
      searchQuery?: string;
      withQrs?: boolean;
      sortBy?: "createdAt" | "transactionAmount" | "transactionNumber" | "status" | "paymentMethod";
      sortOrder?: "asc" | "desc";
      fromDate?: Date;
      toDate?: Date;
      eventFromDate?: Date;
      eventToDate?: Date;

      tx?: DBTransaction;
    },
  ) {
    try {
      // Build where conditions
      const whereConditions = [
        eq(eventTicketTransactionTable.customerId, customerId),
        isNull(eventTicketTransactionTable.deletedByUserAt),
      ];

      if (options?.fromDate) {
        whereConditions.push(gte(eventTicketTransactionTable.createdAt, options.fromDate));
      }

      if (options?.toDate) {
        whereConditions.push(lte(eventTicketTransactionTable.createdAt, options.toDate));
      }

      // Add event date filtering if provided
      if (options?.eventFromDate || options?.eventToDate) {
        const eventDateConditions = [];

        if (options?.eventFromDate) {
          // Event ends on or after the from date (event is still ongoing)
          eventDateConditions.push(gte(eventsTable.endDate, options.eventFromDate));
        }

        if (options?.eventToDate) {
          // Event starts on or before the to date (event has started)
          eventDateConditions.push(lte(eventsTable.startDate, options.eventToDate));
        }

        if (eventDateConditions.length > 0) {
          const eventDateCondition = and(...eventDateConditions);
          if (eventDateCondition) {
            // Use a subquery to filter by event dates
            const eventIdsSubquery = db
              .select({ id: eventsTable.id })
              .from(eventsTable)
              .where(eventDateCondition);

            whereConditions.push(inArray(eventTicketTransactionTable.eventId, eventIdsSubquery));
          }
        }
      }

      // Add search conditions if searchQuery is provided
      if (options?.searchQuery?.trim()) {
        const searchQuery = decodeURIComponent(options.searchQuery.trim());

        // Search across all relevant fields
        const searchConditions = [
          ilike(eventTicketTransactionTable.customerFirstName as any, `%${searchQuery}%`),
          ilike(eventTicketTransactionTable.customerLastName as any, `%${searchQuery}%`),
          ilike(eventTicketTransactionTable.customerEmail as any, `%${searchQuery}%`),
          // Search combined full name
          ilike(
            sql`${eventTicketTransactionTable.customerFirstName} || ' ' || COALESCE(${eventTicketTransactionTable.customerLastName}, '')`,
            `%${searchQuery}%`,
          ),
        ];

        // Add transaction number search if query is numeric or starts with #
        if (/^\d+$/.test(searchQuery) || /^#\d+$/.test(searchQuery)) {
          const transactionNumber = searchQuery.startsWith("#")
            ? parseInt(searchQuery.substring(1))
            : parseInt(searchQuery);
          searchConditions.push(
            eq(eventTicketTransactionTable.transactionNumber, transactionNumber),
          );
        }

        // Add sale reference search - both full reference and numeric part
        searchConditions.push(
          ilike(eventTicketTransactionTable.saleReference as any, `%${searchQuery}%`),
        );

        // If search query is numeric, also search for sale references ending with that number
        if (/^\d+$/.test(searchQuery)) {
          searchConditions.push(
            ilike(eventTicketTransactionTable.saleReference as any, `%_${searchQuery}`),
          );
        }

        whereConditions.push(or(...searchConditions)!);
      }

      const whereClause = whereConditions.length > 1 ? and(...whereConditions) : whereConditions[0];

      const transactions = await db.query.eventTicketTransactionTable.findMany({
        columns: {
          id: true,
          saleReference: true,
          transactionAmount: true,
          currency: true,
          status: true,
          receiptUrl: true,
          cartId: true,
          createdAt: true,
          customerFirstName: true,
          customerLastName: true,
          customerEmail: true,
          paymentMethod: true,
          promoCode: true,
        },
        with: {
          event: {
            columns: {
              name: true,
              slug: true,
              type: true,
              timezone: true,
              startDate: true,
              endDate: true,
              venueName: true,
              flyer: true,
              createdAt: true,
              id: true,
            },
          },
          cart: {
            with: {
              items: {
                columns: {
                  quantity: true,
                  price: true,
                  name: true,
                  description: true,
                  ticketId: true,
                },
              },
            },
          },
          qrs: options?.withQrs
            ? {
                columns: {
                  id: true,
                  isAllowedToCheckin: true,
                  isCheckedIn: true,
                  ticketId: true,
                  cartItemId: true,
                  index: true,
                  transactionId: true,
                },
                with: {
                  cartItem: {
                    columns: {
                      id: true,
                      name: true,
                      description: true,
                      price: true,
                      quantity: true,
                    },
                  },
                },
                orderBy: (qrs, { asc }) => [asc(qrs.index)],
              }
            : undefined,
        },
        where: whereClause,
        orderBy: (transactions, { desc, asc }) => {
          const sortBy = options?.sortBy || "createdAt";
          const sortOrder = options?.sortOrder || "desc";

          // Map sortBy to actual table columns and apply sorting
          switch (sortBy) {
            case "createdAt":
              return sortOrder === "asc"
                ? [asc(transactions.createdAt)]
                : [desc(transactions.createdAt)];
            case "transactionAmount":
              return sortOrder === "asc"
                ? [asc(transactions.transactionAmount)]
                : [desc(transactions.transactionAmount)];
            case "transactionNumber":
              return sortOrder === "asc"
                ? [asc(transactions.transactionNumber)]
                : [desc(transactions.transactionNumber)];
            case "status":
              return sortOrder === "asc" ? [asc(transactions.status)] : [desc(transactions.status)];
            case "paymentMethod":
              return sortOrder === "asc"
                ? [asc(transactions.paymentMethod)]
                : [desc(transactions.paymentMethod)];
            default:
              return [desc(transactions.createdAt)];
          }
        },
      });

      // Transform the data to match the expected output structure
      const groupedTransactions = transactions.map((transaction) => ({
        id: transaction.id,
        saleReference: transaction.saleReference,
        transactionAmount: transaction.transactionAmount,
        currency: transaction.currency,
        status: transaction.status,
        receiptUrl: transaction.receiptUrl,
        cartId: transaction.cartId,
        event: transaction.event,
        eventId: transaction.event.id,
        createdAt: transaction.createdAt,
        paymentMethod: transaction.paymentMethod,
        promoCode: transaction.promoCode,
        customer: {
          firstName: transaction.customerFirstName,
          lastName: transaction.customerLastName,
          email: transaction.customerEmail,
        },
        tickets:
          transaction.cart?.items.map((item) => ({
            id: item.ticketId,
            name: item.name,
            description: item.description,
            price: item.price,
            quantity: item.quantity,
          })) ?? [],
        ...(options?.withQrs && {
          qrs: transaction.qrs?.map((qr: any) => {
            const { cartItem, ...qrWithoutCartItem } = qr;

            return {
              ...qrWithoutCartItem,
              ticket: {
                name: cartItem?.name,
              },
            };
          }),
        }),
      }));

      logger.info("Fetched event ticket transactions by customerId", {
        module: "ticket",
        customerId,
        count: groupedTransactions.length,
        action: "service:eventTicketTransaction:getByCustomerId",
      });
      return groupedTransactions;
    } catch (err) {
      logger.error("Error getting event ticket transaction", {
        module: "ticket",
        action: "service:eventTicketTransaction:getByCustomerId",
        error: err,
        customerId,
        sortBy: options?.sortBy,
        sortOrder: options?.sortOrder,
      });
      throw err;
    }
  }

  export async function getByOrganizerId(
    organizerId: string,
    options?: {
      page?: number;
      limit?: number;
      fromDate?: Date;
      toDate?: Date;
      searchQuery?: string;
      withQrs?: boolean;
      sortBy?:
        | "createdAt"
        | "transactionAmount"
        | "transactionNumber"
        | "customerFirstName"
        | "ticketName"
        | "eventName"
        | "status"
        | "paymentMethod";
      sortOrder?: "asc" | "desc";
    },
  ) {
    logger.info("Getting event ticket transactions by organizerId", {
      module: "ticket",
      organizerId,
      page: options?.page,
      limit: options?.limit,
      fromDate: options?.fromDate,
      toDate: options?.toDate,
      searchQuery: options?.searchQuery,
      sortBy: options?.sortBy,
      sortOrder: options?.sortOrder,
      action: "service:eventTicketTransaction:getByOrganizerId",
    });
    try {
      // Build where condition with date filters and search
      const whereConditions = [eq(eventTicketTransactionTable.organizerId, organizerId)];

      // Add search conditions for all searchable fields
      if (options?.searchQuery?.trim()) {
        const searchQuery = decodeURIComponent(options.searchQuery.trim());

        // Search across all relevant fields
        const searchConditions = [
          ilike(eventTicketTransactionTable.customerFirstName as any, `%${searchQuery}%`),
          ilike(eventTicketTransactionTable.customerLastName as any, `%${searchQuery}%`),
          // Search combined full name
          ilike(
            sql`${eventTicketTransactionTable.customerFirstName} || ' ' || COALESCE(${eventTicketTransactionTable.customerLastName}, '')`,
            `%${searchQuery}%`,
          ),
        ];

        // Add transaction number search if query is numeric or starts with #
        if (/^\d+$/.test(searchQuery) || /^#\d+$/.test(searchQuery)) {
          const transactionNumber = searchQuery.startsWith("#")
            ? parseInt(searchQuery.substring(1))
            : parseInt(searchQuery);
          searchConditions.push(
            eq(eventTicketTransactionTable.transactionNumber, transactionNumber),
          );
        }

        // Add sale reference search - both full reference and numeric part
        searchConditions.push(
          ilike(eventTicketTransactionTable.saleReference as any, `%${searchQuery}%`),
        );

        // If search query is numeric, also search for sale references ending with that number
        if (/^\d+$/.test(searchQuery)) {
          searchConditions.push(
            ilike(eventTicketTransactionTable.saleReference as any, `%_${searchQuery}`),
          );
        }

        whereConditions.push(or(...searchConditions)!);
      }

      if (options?.fromDate) {
        whereConditions.push(gte(eventTicketTransactionTable.createdAt, options.fromDate));
      }

      if (options?.toDate) {
        // Add one day to toDate to include the entire day
        const endOfDay = new Date(options.toDate);
        endOfDay.setDate(endOfDay.getDate() + 1);
        whereConditions.push(lte(eventTicketTransactionTable.createdAt, endOfDay));
      }

      const whereClause = whereConditions.length > 1 ? and(...whereConditions) : whereConditions[0];

      // Get total count for pagination
      const [{ count: totalItems }] = await db
        .select({ count: count() })
        .from(eventTicketTransactionTable)
        .where(whereClause);

      // Execute query with conditional pagination
      const transactions = await db.query.eventTicketTransactionTable.findMany({
        columns: {
          id: true,
          saleReference: true,
          transactionNumber: true,
          transactionAmount: true,
          netTransactionAmount: true,
          organizerShare: true,
          organizerShareWithoutPromo: true,
          refundAmount: true,
          currency: true,
          status: true,
          receiptUrl: true,
          cartId: true,
          createdAt: true,
          customerFirstName: true,
          customerLastName: true,
          customerEmail: true,
          checkinStatus: true,
          checkinQuantity: true,
          transactionType: true,
          paymentMethod: true,
          eventId: true,
          intentId: true,
          cardLastFour: true,
          promoCode: true,
        },
        with: {
          event: {
            columns: {
              name: true,
              slug: true,
              type: true,
              timezone: true,
              flyer: true,
              venueName: true,
              startDate: true,
            },
          },
          cart: {
            with: {
              items: {
                columns: {
                  price: true,
                  name: true,
                  quantity: true,
                  description: true,
                  ticketId: true,
                },
              },
            },
          },
          customer: {
            columns: {
              phoneNumber: true,
              lastName: true,
              firstName: true,
              email: true,
            },
          },
          qrs: options?.withQrs
            ? {
                columns: {
                  id: true,
                  isAllowedToCheckin: true,
                  isCheckedIn: true,
                  ticketId: true,
                  cartItemId: true,
                  index: true,
                  transactionId: true,
                },
                with: {
                  cartItem: {
                    columns: {
                      id: true,
                      name: true,
                      description: true,
                      price: true,
                      quantity: true,
                    },
                  },
                },
                orderBy: (qrs, { asc }) => [asc(qrs.index)],
              }
            : undefined,
        },
        where: whereClause,
        ...(options?.page &&
          options.limit && {
            offset: (options.page - 1) * options.limit,
            limit: options.limit,
          }),
        orderBy: (transactions, { desc, asc }) => {
          const sortBy = options?.sortBy || "createdAt";
          const sortOrder = options?.sortOrder || "desc";

          // Map sortBy to actual table columns and apply sorting
          switch (sortBy) {
            case "createdAt":
              return sortOrder === "asc"
                ? [asc(transactions.createdAt)]
                : [desc(transactions.createdAt)];
            case "transactionAmount":
              return sortOrder === "asc"
                ? [asc(transactions.transactionAmount)]
                : [desc(transactions.transactionAmount)];
            case "transactionNumber":
              return sortOrder === "asc"
                ? [asc(transactions.transactionNumber)]
                : [desc(transactions.transactionNumber)];
            case "customerFirstName":
              return sortOrder === "asc"
                ? [asc(transactions.customerFirstName)]
                : [desc(transactions.customerFirstName)];
            case "ticketName": {
              const ticketNameSubquery = sql`(SELECT name FROM event_ticket_cart_items WHERE cart_id = ${eventTicketTransactionTable.cartId} LIMIT 1)`;
              return sortOrder === "asc" ? [asc(ticketNameSubquery)] : [desc(ticketNameSubquery)];
            }
            case "eventName": {
              const eventNameSubquery = sql`(SELECT name FROM events WHERE id = ${eventTicketTransactionTable.eventId})`;
              return sortOrder === "asc" ? [asc(eventNameSubquery)] : [desc(eventNameSubquery)];
            }
            case "status":
              return sortOrder === "asc" ? [asc(transactions.status)] : [desc(transactions.status)];
            case "paymentMethod":
              return sortOrder === "asc"
                ? [asc(transactions.paymentMethod)]
                : [desc(transactions.paymentMethod)];
            default:
              return [desc(transactions.createdAt)];
          }
        },
      });

      const groupedTransactions = transactions.map((transaction) => ({
        id: transaction.id,
        saleReference: transaction.saleReference,
        transactionAmount: transaction.transactionAmount,
        netTransactionAmount: transaction.netTransactionAmount,
        organizerShare: transaction.organizerShare,
        organizerShareWithoutPromo: transaction.organizerShareWithoutPromo,
        refundAmount: transaction.refundAmount,
        transactionNumber: transaction.transactionNumber,
        currency: transaction.currency,
        status: transaction.status,
        receiptUrl: transaction.receiptUrl,
        cartId: transaction.cartId,
        event: transaction.event,
        eventId: transaction.eventId,
        checkinStatus: transaction.checkinStatus,
        checkinQuantity: transaction.checkinQuantity,
        createdAt: transaction.createdAt,
        transactionType: transaction.transactionType,
        paymentMethod: transaction.paymentMethod,
        intentId: transaction.intentId,
        cardLastFour: transaction.cardLastFour,
        promoCode: transaction.promoCode,
        tickets:
          transaction.cart?.items.map((item) => ({
            id: item.ticketId,
            name: item.name,
            description: item.description,
            price: item.price,
            quantity: item.quantity,
          })) ?? [],
        customer: {
          firstName: transaction.customerFirstName || transaction.customer?.firstName,
          lastName: transaction.customerLastName || transaction.customer?.lastName,
          email: transaction.customerEmail || transaction.customer?.email,
          phone: transaction.customer?.phoneNumber,
        },
        ...(options?.withQrs && {
          qrs: transaction.qrs?.map((qr: any) => {
            const { cartItem, ...qrWithoutCartItem } = qr;

            return {
              ...qrWithoutCartItem,
              ticket: {
                name: cartItem?.name || "Unknown Ticket",
              },
            };
          }),
        }),
      }));

      logger.info("Fetched event ticket transactions by organizerId", {
        module: "ticket",
        organizerId,
        count: transactions.length,
        action: "service:eventTicketTransaction:getByOrganizerId",
      });

      return {
        transactions: groupedTransactions,
        pagination:
          options?.page && options.limit
            ? {
                page: options.page,
                limit: options.limit,
                totalPages: Math.ceil(totalItems / options.limit),
                totalItems,
              }
            : {
                page: 1,
                limit: totalItems,
                totalPages: 1,
                totalItems,
              },
      };
    } catch (err) {
      logger.error("Error getting event ticket transaction", {
        module: "ticket",
        action: "service:eventTicketTransaction:getByOrganizerId",
        error: err,
        organizerId,
        page: options?.page,
        limit: options?.limit,
        fromDate: options?.fromDate,
        toDate: options?.toDate,
        searchQuery: options?.searchQuery,
        sortBy: options?.sortBy,
        sortOrder: options?.sortOrder,
      });
      throw err;
    }
  }

  export async function getByEventId(
    eventId: string,
    options?: {
      page?: number;
      limit?: number;
      fromDate?: Date;
      toDate?: Date;
      searchQuery?: string;
      filter?: "checkedin" | "all" | "pending";
      withUsers?: boolean;
      transactionStatusFilter?: "completed_only" | "include_pending" | "all";
      withEvent?: boolean;
      withQrs?: boolean;
      sortBy?:
        | "createdAt"
        | "transactionAmount"
        | "transactionNumber"
        | "customerFirstName"
        | "ticketName"
        | "eventName"
        | "status"
        | "paymentMethod"
        | "checkinStatus";
      sortOrder?: "asc" | "desc";
    },
  ) {
    logger.info("Getting event ticket transactions by eventId", {
      module: "ticket",
      eventId,
      page: options?.page,
      limit: options?.limit,
      fromDate: options?.fromDate,
      toDate: options?.toDate,
      searchQuery: options?.searchQuery,
      filter: options?.filter,
      sortBy: options?.sortBy,
      sortOrder: options?.sortOrder,
      withQrs: options?.withQrs,
      action: "service:eventTicketTransaction:getByEventId",
    });
    try {
      // Build where condition with date filters and search
      const whereConditions = [eq(eventTicketTransactionTable.eventId, eventId)];

      // Add search conditions for all searchable fields
      if (options?.searchQuery?.trim()) {
        const searchQuery = decodeURIComponent(options.searchQuery.trim());

        // Search across all relevant fields
        const searchConditions = [
          ilike(eventTicketTransactionTable.customerFirstName as any, `%${searchQuery}%`),
          ilike(eventTicketTransactionTable.customerLastName as any, `%${searchQuery}%`),
          // Search combined full name
          ilike(
            sql`${eventTicketTransactionTable.customerFirstName} || ' ' || COALESCE(${eventTicketTransactionTable.customerLastName}, '')`,
            `%${searchQuery}%`,
          ),
        ];

        // Add transaction number search if query is numeric or starts with #
        if (/^\d+$/.test(searchQuery) || /^#\d+$/.test(searchQuery)) {
          const transactionNumber = searchQuery.startsWith("#")
            ? parseInt(searchQuery.substring(1))
            : parseInt(searchQuery);
          searchConditions.push(
            eq(eventTicketTransactionTable.transactionNumber, transactionNumber),
          );
        }

        // Add sale reference search - both full reference and numeric part
        searchConditions.push(
          ilike(eventTicketTransactionTable.saleReference as any, `%${searchQuery}%`),
        );

        // If search query is numeric, also search for sale references ending with that number
        if (/^\d+$/.test(searchQuery)) {
          searchConditions.push(
            ilike(eventTicketTransactionTable.saleReference as any, `%_${searchQuery}`),
          );
        }

        // Add event name and ticket name search using EXISTS subqueries
        // Search in event name
        searchConditions.push(
          sql`EXISTS (
            SELECT 1 FROM ${eventsTable} e
            WHERE e.id = ${eventTicketTransactionTable.eventId}
            AND e.name ILIKE ${`%${searchQuery}%`}
          )`,
        );

        // Search in ticket names (cart items)
        searchConditions.push(
          sql`EXISTS (
            SELECT 1 FROM ${eventTicketCartTable} c
            JOIN ${eventTicketCartItemsTable} ci ON ci.cart_id = c.id
            WHERE c.id = ${eventTicketTransactionTable.cartId}
            AND ci.name ILIKE ${`%${searchQuery}%`}
          )`,
        );

        whereConditions.push(or(...searchConditions)!);
      }

      // Add filter conditions
      if (options?.filter) {
        switch (options.filter) {
          case "checkedin":
            whereConditions.push(
              or(
                eq(
                  eventTicketTransactionTable.checkinStatus,
                  TicketTransactionCheckinStatus.COMPLETE,
                ),
                eq(
                  eventTicketTransactionTable.checkinStatus,
                  TicketTransactionCheckinStatus.PARTIAL,
                ),
              )!,
            );
            break;
          case "pending":
            whereConditions.push(
              or(
                eq(
                  eventTicketTransactionTable.checkinStatus,
                  TicketTransactionCheckinStatus.PENDING,
                ),
                eq(
                  eventTicketTransactionTable.checkinStatus,
                  TicketTransactionCheckinStatus.PARTIAL,
                ),
              )!,
            );
            break;
          case "all":
          default:
            // No additional filter needed for "all"
            break;
        }
      }

      // Add transaction status filtering
      if (options?.transactionStatusFilter && options.transactionStatusFilter !== "all") {
        switch (options.transactionStatusFilter) {
          case "completed_only":
            whereConditions.push(
              eq(eventTicketTransactionTable.status, TransactionStatus.COMPLETED),
            );
            break;
          case "include_pending":
            // Since there's no PENDING in TransactionStatus, we'll include all non-refunded transactions
            // This effectively means completed transactions only
            whereConditions.push(
              eq(eventTicketTransactionTable.status, TransactionStatus.COMPLETED),
            );
            break;
          default:
            // No additional filter needed for "all"
            break;
        }

        // Always exclude refunded and partially refunded transactions
        whereConditions.push(
          and(
            ne(eventTicketTransactionTable.status, TransactionStatus.REFUNDED),
            ne(eventTicketTransactionTable.status, TransactionStatus.PARTIALLY_REFUNDED),
          )!,
        );
      }

      if (options?.fromDate) {
        whereConditions.push(gte(eventTicketTransactionTable.createdAt, options.fromDate));
      }

      if (options?.toDate) {
        // Add one day to toDate to include the entire day
        const endOfDay = new Date(options.toDate);
        endOfDay.setDate(endOfDay.getDate() + 1);
        whereConditions.push(lte(eventTicketTransactionTable.createdAt, endOfDay));
      }

      const whereClause = whereConditions.length > 1 ? and(...whereConditions) : whereConditions[0];

      let totalItems = 0;
      let offset: number | undefined = undefined;
      let limit: number | undefined = undefined;

      if (options?.page !== undefined && options?.limit !== undefined) {
        offset = (options.page - 1) * options.limit;
        limit = options.limit;
      }

      // Always get total count for pagination if page/limit provided
      if (options?.page !== undefined && options?.limit !== undefined) {
        const [{ count: countResult }] = await db
          .select({ count: count() })
          .from(eventTicketTransactionTable)
          .where(whereClause);
        totalItems = countResult;
      }

      // Get event stats (includes checkin stats)
      const eventStats = await db.query.eventsTable.findFirst({
        where: eq(eventsTable.id, eventId),
        columns: {
          stats: true,
        },
      });

      const totalCheckedIn = eventStats?.stats.totalCheckedIn || 0;
      const totalPending = (eventStats?.stats.totalTicketsSold || 0) - totalCheckedIn;

      const transactions = await db.query.eventTicketTransactionTable.findMany({
        columns: {
          id: true,
          saleReference: true,
          transactionAmount: true,
          organizerShare: true,
          organizerShareWithoutPromo: true,
          transactionNumber: true,
          currency: true,
          status: true,
          createdAt: true,
          customerFirstName: true,
          customerLastName: true,
          customerEmail: true,
          checkinStatus: true,
          checkinQuantity: true,
          transactionType: true,
          paymentMethod: true,
          customerId: true,
          eventId: true,
          intentId: true,
          cardLastFour: true,
          refundAmount: true,
          promoCode: true,
        },
        with: {
          ...(options?.withEvent || options?.sortBy === "eventName"
            ? {
                event: {
                  columns: {
                    name: true,
                    slug: true,
                    type: true,
                    timezone: true,
                    flyer: true,
                    venueName: true,
                    startDate: true,
                  },
                },
              }
            : {}),
          ...(options?.withUsers
            ? {
                customer: {
                  columns: {
                    id: true,
                    firstName: true,
                    lastName: true,
                    email: true,
                    phoneNumber: true,
                    avatarUrl: true,
                  },
                },
              }
            : {}),
          cart: {
            with: {
              items: {
                columns: {
                  quantity: true,
                  name: true,
                  price: true,
                  ticketId: true,
                  description: true,
                },
              },
            },
          },
          ...(options?.withQrs
            ? {
                qrs: {
                  columns: {
                    id: true,
                    isAllowedToCheckin: true,
                    isCheckedIn: true,
                    index: true,
                  },
                  with: {
                    cartItem: {
                      columns: {
                        id: true,
                        name: true,
                        description: true,
                        price: true,
                        quantity: true,
                      },
                    },
                  },
                  orderBy: (qrs, { asc }) => [asc(qrs.index)],
                },
              }
            : {}),
        },
        where: whereClause,
        ...(offset !== undefined ? { offset } : {}),
        ...(limit !== undefined ? { limit } : {}),
        orderBy: (transactions, { desc, asc }) => {
          const sortBy = options?.sortBy || "createdAt";
          const sortOrder = options?.sortOrder || "desc";

          // Map sortBy to actual table columns and apply sorting
          switch (sortBy) {
            case "createdAt":
              return sortOrder === "asc"
                ? [asc(transactions.createdAt)]
                : [desc(transactions.createdAt)];
            case "transactionAmount":
              return sortOrder === "asc"
                ? [asc(transactions.transactionAmount)]
                : [desc(transactions.transactionAmount)];
            case "transactionNumber":
              return sortOrder === "asc"
                ? [asc(transactions.transactionNumber)]
                : [desc(transactions.transactionNumber)];
            case "customerFirstName":
              return sortOrder === "asc"
                ? [asc(transactions.customerFirstName)]
                : [desc(transactions.customerFirstName)];
            case "ticketName": {
              const ticketNameSubquery = sql`(SELECT name FROM event_ticket_cart_items WHERE cart_id = ${eventTicketTransactionTable.cartId} LIMIT 1)`;
              return sortOrder === "asc" ? [asc(ticketNameSubquery)] : [desc(ticketNameSubquery)];
            }
            case "eventName": {
              const eventNameSubquery = sql`(SELECT name FROM events WHERE id = ${eventTicketTransactionTable.eventId})`;
              return sortOrder === "asc" ? [asc(eventNameSubquery)] : [desc(eventNameSubquery)];
            }
            case "status":
              return sortOrder === "asc" ? [asc(transactions.status)] : [desc(transactions.status)];
            case "paymentMethod":
              return sortOrder === "asc"
                ? [asc(transactions.paymentMethod)]
                : [desc(transactions.paymentMethod)];
            case "checkinStatus":
              return sortOrder === "asc"
                ? [asc(transactions.checkinStatus)]
                : [desc(transactions.checkinStatus)];
            default:
              return [desc(transactions.createdAt)];
          }
        },
      });

      const groupedTransactions = transactions.map((transaction: any) => {
        return {
          id: transaction.id,
          saleReference: transaction.saleReference,
          transactionAmount: transaction.transactionAmount,
          organizerShare: transaction.organizerShare,
          organizerShareWithoutPromo: transaction.organizerShareWithoutPromo,
          transactionNumber: transaction.transactionNumber,
          currency: transaction.currency,
          status: transaction.status,
          checkinStatus: transaction.checkinStatus,
          checkinQuantity: transaction.checkinQuantity,
          createdAt: transaction.createdAt,
          transactionType: transaction.transactionType,
          paymentMethod: transaction.paymentMethod,
          customerId: transaction.customerId,
          eventId: transaction.eventId,
          customerFirstName: transaction.customerFirstName,
          customerLastName: transaction.customerLastName,
          customerEmail: transaction.customerEmail,
          intentId: transaction.intentId,
          cardLastFour: transaction.cardLastFour,
          event: transaction.event,
          refundAmount: transaction.refundAmount,
          promoCode: transaction.promoCode,
          tickets:
            transaction.cart?.items.map((item: any) => ({
              id: item.ticketId,
              name: item.name,
              description: item.description,
              price: item.price,
              quantity: item.quantity,
            })) ?? [],
          ...(options?.withUsers && transaction.customer ? { customer: transaction.customer } : {}),
          ...(options?.withQrs && {
            qrs: transaction.qrs?.map((qr: any) => {
              const { cartItem, ...qrWithoutCartItem } = qr;

              return {
                ...qrWithoutCartItem,
                ticket: {
                  name: cartItem?.name || "Unknown Ticket",
                },
              };
            }),
          }),
        };
      });

      logger.info("Fetched event ticket transactions by eventId", {
        module: "ticket",
        eventId,
        count: transactions.length,
        action: "service:eventTicketTransaction:getByEventId",
      });

      if (options?.page !== undefined && options?.limit !== undefined) {
        return {
          transactions: groupedTransactions,
          pagination: {
            page: options.page,
            limit: options.limit,
            totalPages: Math.ceil(totalItems / options.limit),
            totalItems,
          },
          checkinStats: {
            totalPending,
            totalCheckedIn,
          },
          ticketStats: {
            totalSold: eventStats?.stats.totalTicketsSold,
            totalTickets: eventStats?.stats.totalTicketsAmount,
          },
        };
      } else {
        return {
          transactions: groupedTransactions,
          checkinStats: {
            totalPending,
            totalCheckedIn,
          },
        };
      }
    } catch (err) {
      logger.error("Error getting event ticket transaction by eventId", {
        module: "ticket",
        action: "service:eventTicketTransaction:getByEventId",
        error: err,
        eventId,
        page: options?.page,
        limit: options?.limit,
        fromDate: options?.fromDate,
        toDate: options?.toDate,
        searchQuery: options?.searchQuery,
        filter: options?.filter,
        sortBy: options?.sortBy,
        sortOrder: options?.sortOrder,
      });
      throw err;
    }
  }

  /**
   * Get event ticket transactions by organizer ID and customer ID
   * @param organizerId ID of the organizer
   * @param customerId ID of the customer
   * @returns List of event ticket transactions
   */
  export async function getByOrganizerAndCustomerId(
    organizerId: string,
    customerId: string,
    options?: {
      searchQuery?: string;
      withQrs?: boolean;
      sortBy?: "createdAt" | "transactionAmount" | "transactionNumber" | "status" | "paymentMethod";
      sortOrder?: "asc" | "desc";
      tx?: DBTransaction;
    },
  ) {
    logger.info("Getting event ticket transactions by organizerId and customerId", {
      module: "ticket",
      organizerId,
      customerId,
      sortBy: options?.sortBy,
      sortOrder: options?.sortOrder,
      action: "service:eventTicketTransaction:getByOrganizerAndCustomerId",
    });
    try {
      const queryBuilder = options?.tx || db;

      // Build where conditions
      const whereConditions = [
        eq(eventTicketTransactionTable.organizerId, organizerId),
        eq(eventTicketTransactionTable.customerId, customerId),
      ];

      // Add search conditions if searchQuery is provided
      if (options?.searchQuery?.trim()) {
        const searchQuery = decodeURIComponent(options.searchQuery.trim());

        // Search across all relevant fields
        const searchConditions = [
          ilike(eventTicketTransactionTable.customerFirstName as any, `%${searchQuery}%`),
          ilike(eventTicketTransactionTable.customerLastName as any, `%${searchQuery}%`),
          ilike(eventTicketTransactionTable.customerEmail as any, `%${searchQuery}%`),
          // Search combined full name
          ilike(
            sql`${eventTicketTransactionTable.customerFirstName} || ' ' || COALESCE(${eventTicketTransactionTable.customerLastName}, '')`,
            `%${searchQuery}%`,
          ),
        ];

        // Add transaction number search if query is numeric or starts with #
        if (/^\d+$/.test(searchQuery) || /^#\d+$/.test(searchQuery)) {
          const transactionNumber = searchQuery.startsWith("#")
            ? parseInt(searchQuery.substring(1))
            : parseInt(searchQuery);
          searchConditions.push(
            eq(eventTicketTransactionTable.transactionNumber, transactionNumber),
          );
        }

        // Add sale reference search - both full reference and numeric part
        searchConditions.push(
          ilike(eventTicketTransactionTable.saleReference as any, `%${searchQuery}%`),
        );

        // If search query is numeric, also search for sale references ending with that number
        if (/^\d+$/.test(searchQuery)) {
          searchConditions.push(
            ilike(eventTicketTransactionTable.saleReference as any, `%_${searchQuery}`),
          );
        }

        whereConditions.push(or(...searchConditions)!);
      }

      const whereClause = whereConditions.length > 1 ? and(...whereConditions) : whereConditions[0];

      const transactions = await queryBuilder.query.eventTicketTransactionTable.findMany({
        columns: {
          id: true,
          saleReference: true,
          transactionAmount: true,
          transactionNumber: true,
          organizerShare: true,
          currency: true,
          status: true,
          receiptUrl: true,
          cartId: true,
          createdAt: true,
          transactionType: true,
          paymentMethod: true,
          eventId: true,
          intentId: true,
        },
        with: {
          event: {
            columns: {
              name: true,
              slug: true,
              type: true,
              timezone: true,
              startDate: true,
              endDate: true,
              venueName: true,
              flyer: true,
            },
          },
          cart: {
            with: {
              items: {
                columns: {
                  quantity: true,
                  name: true,
                  price: true,
                  description: true,
                  ticketId: true,
                },
              },
            },
          },
          qrs: options?.withQrs
            ? {
                columns: {
                  id: true,
                  isAllowedToCheckin: true,
                  isCheckedIn: true,
                  ticketId: true,
                  cartItemId: true,
                  index: true,
                },
                with: {
                  cartItem: {
                    columns: {
                      id: true,
                      name: true,
                      description: true,
                      price: true,
                      quantity: true,
                    },
                  },
                },
                orderBy: (qrs, { asc }) => [asc(qrs.index)],
              }
            : undefined,
        },
        where: whereClause,
        orderBy: (transactions, { desc, asc }) => {
          const sortBy = options?.sortBy || "createdAt";
          const sortOrder = options?.sortOrder || "desc";

          // Map sortBy to actual table columns and apply sorting
          switch (sortBy) {
            case "createdAt":
              return sortOrder === "asc"
                ? [asc(transactions.createdAt)]
                : [desc(transactions.createdAt)];
            case "transactionAmount":
              return sortOrder === "asc"
                ? [asc(transactions.transactionAmount)]
                : [desc(transactions.transactionAmount)];
            case "transactionNumber":
              return sortOrder === "asc"
                ? [asc(transactions.transactionNumber)]
                : [desc(transactions.transactionNumber)];
            case "status":
              return sortOrder === "asc" ? [asc(transactions.status)] : [desc(transactions.status)];
            case "paymentMethod":
              return sortOrder === "asc"
                ? [asc(transactions.paymentMethod)]
                : [desc(transactions.paymentMethod)];
            default:
              return [desc(transactions.createdAt)];
          }
        },
      });

      // Transform the data to match the expected output structure
      const groupedTransactions = transactions.map((transaction) => ({
        id: transaction.id,
        saleReference: transaction.saleReference,
        transactionAmount: transaction.transactionAmount,
        organizerShare: transaction.organizerShare,
        transactionNumber: transaction.transactionNumber,
        currency: transaction.currency,
        status: transaction.status,
        receiptUrl: transaction.receiptUrl,
        cartId: transaction.cartId,
        event: transaction.event,
        eventId: transaction.eventId,
        transactionType: transaction.transactionType,
        paymentMethod: transaction.paymentMethod,
        createdAt: transaction.createdAt,
        intentId: transaction.intentId,
        tickets:
          transaction.cart?.items.map((item) => ({
            id: item.ticketId,
            name: item.name,
            description: item.description,
            price: item.price,
            quantity: item.quantity,
          })) ?? [],
        ...(options?.withQrs && {
          qrs: transaction.qrs?.map((qr: any) => {
            const { cartItem, ...qrWithoutCartItem } = qr;
            return {
              ...qrWithoutCartItem,
              ticket: {
                name: cartItem?.name || "Unknown Ticket",
              },
            };
          }),
        }),
      }));

      logger.info("Fetched event ticket transactions by organizerId and customerId", {
        module: "ticket",
        organizerId,
        customerId,
        count: groupedTransactions.length,
        action: "service:eventTicketTransaction:getByOrganizerAndCustomerId",
      });
      return groupedTransactions;
    } catch (err) {
      logger.error("Error getting event ticket transactions", {
        module: "ticket",
        action: "service:eventTicketTransaction:getByOrganizerIdAndCustomerId",
        error: err,
        organizerId,
        customerId,
        sortBy: options?.sortBy,
        sortOrder: options?.sortOrder,
      });
      throw err;
    }
  }

  /**
   * Get transaction by id
   * @param id of the transaction
   * @param options extra options to configure the query
   */
  export async function getById(
    id: string,
    options?: {
      withIntent?: boolean;
      withEvent?: boolean;
      withCart?: boolean;
      withCheckins?: boolean;
      withQrs?: boolean;
      serialize?: boolean;
    },
  ) {
    try {
      const transaction = await db.query.eventTicketTransactionTable.findFirst({
        where: eq(eventTicketTransactionTable.id, id),
        with: {
          event: options?.withEvent
            ? {
                columns: {
                  name: true,
                  flyer: true,
                },
              }
            : undefined,
          cart: options?.withCart
            ? {
                with: {
                  items: {
                    columns: {
                      id: true,
                      name: true,
                      quantity: true,
                      price: true,
                      description: true,
                      ticketId: true,
                    },
                  },
                },
              }
            : {
                with: {
                  items: true,
                },
              },
          checkins: options?.withCheckins
            ? {
                columns: {
                  id: true,
                  checkinQuantity: true,
                  createdAt: true,
                },
                with: {
                  items: {
                    columns: {
                      id: true,
                      cartItemId: true,
                      checkinQuantity: true,
                      createdAt: true,
                    },
                  },
                },
              }
            : undefined,
          intent: options?.withIntent || undefined,
          qrs: options?.withQrs
            ? {
                columns: {
                  id: true,
                  isAllowedToCheckin: true,
                  isCheckedIn: true,
                  ticketId: true,
                  transactionId: true,
                  cartItemId: true,
                  index: true,
                },
                with: {
                  cartItem: {
                    columns: {
                      id: true,
                      name: true,
                      description: true,
                      price: true,
                      quantity: true,
                    },
                  },
                },
                orderBy: (qrs, { asc }) => [asc(qrs.index)],
              }
            : undefined,
        },
      });

      if (!transaction) {
        return null;
      }

      // Return original database structure if no transformation flags are used
      if (
        !options?.withEvent &&
        !options?.withCheckins &&
        !options?.withCart &&
        !options?.serialize
      ) {
        return transaction;
      }

      // Transform the data if detailed information is requested
      const detailedTransaction = {
        id: transaction.id,
        saleReference: transaction.saleReference,
        transactionAmount: transaction.transactionAmount,
        currency: transaction.currency,
        status: transaction.status,
        receiptUrl: transaction.receiptUrl,
        createdAt: transaction.createdAt,
        customerFirstName: transaction.customerFirstName,
        customerLastName: transaction.customerLastName,
        customerEmail: transaction.customerEmail,
        checkinStatus: transaction.checkinStatus,
        checkinQuantity: transaction.checkinQuantity,
        transactionType: transaction.transactionType,
        paymentMethod: transaction.paymentMethod,
        eventId: transaction.eventId,
        customerId: transaction.customerId,
        organizerId: transaction.organizerId,
        transactionNumber: transaction.transactionNumber,
        refundAmount: transaction.refundAmount,
        organizerShare: transaction.organizerShare,
        isCheckinAllowed: transaction.isCheckinAllowed,
        platformFee: transaction.platformFee,
        ...(options?.withEvent && transaction.event
          ? {
              event: {
                name: transaction.event.name,
                flyer: transaction.event.flyer,
              },
            }
          : {}),
        ...(options?.withQrs && transaction.qrs
          ? {
              qrs: transaction.qrs.map((qr: any) => {
                const { cartItem, ...qrWithoutCartItem } = qr;
                return {
                  ...qrWithoutCartItem,
                  ticket: {
                    name: cartItem?.name || "Unknown Ticket",
                  },
                };
              }),
            }
          : {}),
        ...(options?.withCart && transaction.cart
          ? {
              tickets: transaction.cart.items.map((item) => {
                // Find check-in information for this cart item if checkins are requested
                let checkinItems: any[] = [];
                let totalCheckinQuantity = 0;
                let checkinTimes: any[] = [];

                if (options?.withCheckins && transaction.checkins) {
                  checkinItems =
                    transaction.checkins.flatMap(
                      (checkin) =>
                        // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
                        (checkin as any).items?.filter(
                          (checkinItem: any) => checkinItem.cartItemId === item.id,
                        ) || [],
                    ) || [];

                  totalCheckinQuantity = checkinItems.reduce(
                    (sum, checkinItem) => sum + checkinItem.checkinQuantity,
                    0,
                  );

                  checkinTimes = checkinItems.map((checkinItem) => ({
                    checkinTime: checkinItem.createdAt,
                    quantity: checkinItem.checkinQuantity,
                  }));
                }

                return {
                  id: item.ticketId,
                  name: item.name,
                  quantity: item.quantity,
                  cost: item.price,
                  description: item.description,
                  ...(options?.withCheckins
                    ? {
                        checkinQuantity: totalCheckinQuantity,
                        checkinTimes: checkinTimes,
                      }
                    : {}),
                };
              }),
            }
          : {}),
        ...(options?.serialize && transaction.cart
          ? {
              cart: transaction.cart,
            }
          : {}),
        ...(options?.withIntent && transaction.intent
          ? {
              intent: transaction.intent,
            }
          : {}),
      };

      return detailedTransaction;
    } catch (err) {
      logger.error("Error getting event ticket transaction", {
        module: "ticket",
        action: "service:eventTicketTransaction:getById",
        error: err,
        id,
      });
      throw err;
    }
  }

  /**
   * Get transactions by ticket ID
   * @param ticketId ID of the ticket
   * @param options extra options to configure the query
   */
  export async function getByTicketId(
    ticketId: string,
    options?: {
      withIntent?: boolean;
      withEvent?: boolean;
      withCart?: boolean;
      withCheckins?: boolean;
      serialize?: boolean;
      limit?: number;
    },
  ) {
    try {
      const transactions = await db.query.eventTicketTransactionTable.findMany({
        where: sql`EXISTS (
          SELECT 1 FROM ${eventTicketCartTable} c
          JOIN ${eventTicketCartItemsTable} ci ON ci.cart_id = c.id
          WHERE c.id = ${eventTicketTransactionTable.cartId}
          AND ci.ticket_id = ${ticketId}
        )`,
        with: {
          event: options?.withEvent
            ? {
                columns: {
                  name: true,
                  flyer: true,
                },
              }
            : undefined,
          cart: options?.withCart
            ? {
                with: {
                  items: {
                    columns: {
                      id: true,
                      name: true,
                      quantity: true,
                      price: true,
                      description: true,
                      ticketId: true,
                    },
                  },
                },
              }
            : undefined,
          checkins: options?.withCheckins
            ? {
                columns: {
                  id: true,
                  checkinQuantity: true,
                  createdAt: true,
                },
              }
            : undefined,
          intent: options?.withIntent || undefined,
        },
        limit: options?.limit,
      });

      return transactions;
    } catch (err) {
      logger.error("Error getting event ticket transactions by ticketId", {
        module: "ticket",
        action: "service:eventTicketTransaction:getByTicketId",
        error: err,
        ticketId,
      });
      throw err;
    }
  }

  /**
   * Updates the event ticket transaction with the given transaction ID using the provided payload.
   *
   * @param transactionId The unique identifier of the transaction to be updated.
   * @param payload things to update
   * @param options extra options to configure the query
   */
  export async function update(
    transactionId: string,
    payload: UpdateEventTicketTransaction,
    options?: {
      /**
       * Transaction instance
       */
      tx?: DBTransaction;
    },
  ) {
    logger.info("Updating event ticket transaction", {
      module: "ticket",
      transactionId,
      payload,
      action: "service:eventTicketTransaction:update",
    });
    try {
      const queryBuilder = options?.tx ?? db;

      const [updatedTransaction] = await queryBuilder
        .update(eventTicketTransactionTable)
        .set(payload)
        .where(eq(eventTicketTransactionTable.id, transactionId))
        .returning();

      logger.audit("Event ticket transaction updated", {
        module: "ticket",
        action: "service:eventTicketTransaction:update",
        updatedTransaction,
      });

      return updatedTransaction;
    } catch (err) {
      logger.error("Error updating event ticket transaction", {
        module: "ticket",
        action: "service:eventTicketTransaction:update",
        error: err,
        transactionId,
        payload,
      });
      throw err;
    }
  }

  export async function getCountByUserId(userId: string) {
    try {
      const [{ count: transactionCount }] = await db
        .select({ count: count() })
        .from(eventTicketTransactionTable)
        .where(eq(eventTicketTransactionTable.customerId, userId));

      return transactionCount;
    } catch (err) {
      logger.error("Error getting event ticket transaction count", {
        module: "ticket",
        action: "service:eventTicketTransaction:getCountByUserId",
        error: err,
        userId,
      });
      throw err;
    }
  }

  export async function getTransactionAmountByOrganizerId(
    organizerId: string,
    options?: {
      filter?: TicketTransactionType;
    },
  ) {
    try {
      const whereClause = [eq(eventTicketTransactionTable.organizerId, organizerId)];

      if (options?.filter) {
        whereClause.push(eq(eventTicketTransactionTable.transactionType, options.filter));
      }

      // Count all transactions
      const [{ count: transactionCount }] = await db
        .select({ count: count() })
        .from(eventTicketTransactionTable)
        .where(and(...whereClause));

      return transactionCount;
    } catch (err) {
      logger.error("Error getting event ticket transaction count", {
        module: "ticket",
        action: "service:eventTicketTransaction:getCountByOrganizerId",
        error: err,
        organizerId,
      });
      throw err;
    }
  }

  export async function getTransactionAmountByEventId(
    eventId: string,
    options?: {
      filter?: TicketTransactionType;
    },
  ) {
    try {
      const whereClause = [eq(eventTicketTransactionTable.eventId, eventId)];

      if (options?.filter) {
        whereClause.push(eq(eventTicketTransactionTable.transactionType, options.filter));
      }

      // Count all transactions
      const [{ count: transactionCount }] = await db
        .select({ count: count() })
        .from(eventTicketTransactionTable)
        .where(and(...whereClause));

      return transactionCount;
    } catch (err) {
      logger.error("Error getting event ticket transaction count", {
        module: "ticket",
        action: "service:eventTicketTransaction:getCountByOrganizerId",
        error: err,
        eventId,
      });
      throw err;
    }
  }

  export async function getAll(options?: {
    withIntent?: boolean;
    withPromo?: boolean;
    withCart?: boolean;
    withQrs?: boolean;
  }) {
    try {
      return await db.query.eventTicketTransactionTable.findMany({
        with: {
          intent: options?.withIntent ? true : undefined,
          promo: options?.withPromo ? true : undefined,
          cart: options?.withCart
            ? {
                with: {
                  items: true,
                },
              }
            : undefined,
          qrs: options?.withQrs
            ? {
                columns: {
                  id: true,
                  isAllowedToCheckin: true,
                  isCheckedIn: true,
                  ticketId: true,
                  cartItemId: true,
                  index: true,
                  transactionId: true,
                },
                with: {
                  cartItem: {
                    columns: {
                      id: true,
                      name: true,
                      description: true,
                      price: true,
                      quantity: true,
                    },
                  },
                },
                orderBy: (qrs, { asc }) => [asc(qrs.index)],
              }
            : undefined,
        },
      });
    } catch (err) {
      logger.error("Error getting all event ticket transactions", {
        module: "ticket",
        action: "service:eventTicketTransaction:getAll",
        error: err,
      });
      throw err;
    }
  }

  export async function getTotalTicketsSoldByOrganizerId(organizerId: string) {
    try {
      const [{ count: totalTicketsSold }] = await db
        .select({ count: count() })
        .from(eventTicketTransactionTable)
        .where(eq(eventTicketTransactionTable.organizerId, organizerId));

      return totalTicketsSold;
    } catch (err) {
      logger.error("Error getting total tickets sold by organizerId", {
        module: "ticket",
        action: "service:eventTicketTransaction:getTotalTicketsSoldByOrganizerId",
        error: err,
        organizerId,
      });
      throw err;
    }
  }

  /**
   * Get the latest event ticket transaction by organizer ID and customer ID
   * @param organizerId ID of the organizer
   * @param customerId ID of the customer
   * @param options extra options to configure the query
   * @returns Latest event ticket transaction or null if none found
   */
  export async function getLatestByOrganizerAndCustomerId(
    organizerId: string,
    customerId: string,
    options?: {
      tx?: DBTransaction;
    },
  ) {
    try {
      const queryBuilder = options?.tx || db;

      // Build where conditions
      const whereConditions = [
        eq(eventTicketTransactionTable.organizerId, organizerId),
        eq(eventTicketTransactionTable.customerId, customerId),
      ];

      const whereClause = and(...whereConditions);

      const transaction = await queryBuilder.query.eventTicketTransactionTable.findFirst({
        columns: {
          id: true,
          saleReference: true,
          transactionAmount: true,
          transactionNumber: true,
          organizerShare: true,
          currency: true,
          status: true,
          receiptUrl: true,
          cartId: true,
          createdAt: true,
          transactionType: true,
          paymentMethod: true,
          eventId: true,
          intentId: true,
          customerFirstName: true,
          customerLastName: true,
          customerEmail: true,
        },
        with: {
          event: {
            columns: {
              name: true,
              slug: true,
              type: true,
              timezone: true,
              startDate: true,
              endDate: true,
              venueName: true,
              flyer: true,
            },
          },
          cart: {
            with: {
              items: {
                columns: {
                  quantity: true,
                  name: true,
                  price: true,
                  description: true,
                  ticketId: true,
                },
              },
            },
          },
        },
        where: whereClause,
        orderBy: (transactions, { desc }) => [desc(transactions.createdAt)],
      });

      if (!transaction) {
        logger.info("No transaction found for organizerId and customerId", {
          module: "ticket",
          organizerId,
          customerId,
          action: "service:eventTicketTransaction:getLatestByOrganizerAndCustomerId",
        });
        return null;
      }

      // Transform the data to match the expected output structure
      const transformedTransaction = {
        id: transaction.id,
        saleReference: transaction.saleReference,
        transactionAmount: transaction.transactionAmount,
        organizerShare: transaction.organizerShare,
        transactionNumber: transaction.transactionNumber,
        currency: transaction.currency,
        status: transaction.status,
        receiptUrl: transaction.receiptUrl,
        cartId: transaction.cartId,
        event: transaction.event,
        eventId: transaction.eventId,
        transactionType: transaction.transactionType,
        paymentMethod: transaction.paymentMethod,
        createdAt: transaction.createdAt,
        intentId: transaction.intentId,
        customer: {
          firstName: transaction.customerFirstName,
          lastName: transaction.customerLastName,
          email: transaction.customerEmail,
        },
        tickets:
          transaction.cart?.items.map((item) => ({
            id: item.ticketId,
            name: item.name,
            description: item.description,
            price: item.price,
            quantity: item.quantity,
          })) ?? [],
      };

      logger.info("Fetched latest event ticket transaction by organizerId and customerId", {
        module: "ticket",
        organizerId,
        customerId,
        transactionId: transformedTransaction.id,
        action: "service:eventTicketTransaction:getLatestByOrganizerAndCustomerId",
      });
      return transformedTransaction;
    } catch (err) {
      logger.error("Error getting latest event ticket transaction", {
        module: "ticket",
        action: "service:eventTicketTransaction:getLatestByOrganizerAndCustomerId",
        error: err,
        organizerId,
        customerId,
      });
      throw err;
    }
  }

  export async function deleteAllForUserByUserId(userId: string, options?: { tx?: DBTransaction }) {
    try {
      const queryBuilder = options?.tx ?? db;

      const deletedTransactions = await queryBuilder
        .update(eventTicketTransactionTable)
        .set({
          deletedByUserAt: new Date(),
        })
        .where(eq(eventTicketTransactionTable.customerId, userId))
        .returning();

      logger.audit("Event ticket transaction deleted for user by id", {
        module: "ticket",
        action: "service:eventTicketTransaction:deleteForUserById",
        userId,
        deletedTransactions,
      });

      return deletedTransactions;
    } catch (err) {
      logger.error("Error deleting event ticket transaction for user by id", {
        module: "ticket",
        action: "service:eventTicketTransaction:deleteForUserById",
        error: err,
        userId: userId,
      });
      throw err;
    }
  }
}
