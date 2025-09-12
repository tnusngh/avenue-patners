import { and, eq, isNull, inArray, or, ilike, sql } from "drizzle-orm";
import logger from "../../lib/logger";
import { db } from "../connection";
import { type NewContactListContact, type NewContactList, contactListsTable } from "../schema";
import { contactListsContactsTable } from "../schema/marketing/contact_lists_contacts.db";

type NewContactListPayload = NewContactList & {
  contacts: Omit<NewContactListContact, "contactListId">[];
};

export namespace ContactListsService {
  /**
   * Creates a new contact list with the provided items.
   * @param payload Contact list and items to create
   */
  export async function create(payload: NewContactListPayload) {
    try {
      const contactList = await db.transaction(async (tx) => {
        const [contactList] = await tx
          .insert(contactListsTable)
          .values({
            title: payload.title,
            description: payload.description,
            organizerId: payload.organizerId,
            stats: {
              totalContacts: payload.contacts.length,
              totalSubscribed: payload.contacts.length,
            },
          })
          .returning();

        const contacts = await tx
          .insert(contactListsContactsTable)
          .values(
            payload.contacts.map((contact) => ({
              contactListId: contactList.id,
              userId: contact.userId || null,
              organizerCustomerId: contact.organizerCustomerId || null,
              firstName: contact.firstName,
              lastName: contact.lastName,
              email: contact.email || null,
              phone: contact.phone || null,
            })),
          )
          .returning();

        return {
          ...contactList,
          contacts,
        };
      });

      logger.audit("Contact list created", {
        contactListId: contactList.id,
        payload,
        module: "marketing",
        action: "service:contactLists:create",
      });

      return contactList;
    } catch (err) {
      logger.error("Error creating contact list", {
        error: err,
        payload,
        module: "marketing",
        action: "service:contact-lists:create",
      });

      throw err;
    }
  }

  /**
   * Get all contact lists.
   * @param options Options for fetching contact lists.
   */
  export async function getByOrganizerId(
    organizerId: string,
    options?: {
      serialize?: boolean;
      searchQuery?: string;
      sortBy?: "firstName" | "lastName" | "role" | "eventsAssigned" | "createdAt";
      sortOrder?: "asc" | "desc";
    },
  ) {
    try {
      // Build where conditions
      const whereConditions = [
        eq(contactListsTable.organizerId, organizerId),
        isNull(contactListsTable.deletedAt),
      ];

      // Add search conditions if searchQuery is provided
      if (options?.searchQuery?.trim()) {
        const searchQuery = decodeURIComponent(options.searchQuery.trim());
        whereConditions.push(
          or(
            ilike(contactListsTable.title, `%${searchQuery}%`),
            ilike(contactListsTable.description, `%${searchQuery}%`),
          )!,
        );
      }

      return await db.query.contactListsTable.findMany({
        where: and(...whereConditions),

        columns: options?.serialize
          ? {
              id: true,
              title: true,
              description: true,
              createdAt: true,
              stats: true,
            }
          : undefined,

        orderBy: (contactLists, { desc, asc }) => {
          const sortBy = options?.sortBy || "createdAt";
          const sortOrder = options?.sortOrder || "desc";

          // Map sortBy to actual table columns and apply sorting
          switch (sortBy) {
            case "firstName":
              // For contact lists, we'll sort by title as a proxy for firstName
              return sortOrder === "asc" ? [asc(contactLists.title)] : [desc(contactLists.title)];
            case "lastName":
              // For contact lists, we'll sort by description as a proxy for lastName
              return sortOrder === "asc"
                ? [asc(contactLists.description)]
                : [desc(contactLists.description)];
            case "role":
              // For contact lists, we'll sort by title as a proxy for role
              return sortOrder === "asc" ? [asc(contactLists.title)] : [desc(contactLists.title)];
            case "createdAt":
              return sortOrder === "asc"
                ? [asc(contactLists.createdAt)]
                : [desc(contactLists.createdAt)];
            default:
              return [desc(contactLists.createdAt)];
          }
        },
      });
    } catch (err) {
      logger.error("Error fetching all contact lists", {
        error: err,
        options,
        module: "marketing",
        action: "service:contactLists:getAll",
      });

      throw err;
    }
  }

  /**
   * Get a contact list by its ID.
   * @param id The ID of the contact list to fetch.
   * @param options Options for fetching the contact list.
   */
  export async function getById(
    id: string,
    options?: {
      serialize?: boolean;
      withContacts?: boolean;
      searchQuery?: string;
      sortBy?: "firstName" | "lastName" | "email" | "phone" | "createdAt";
      sortOrder?: "asc" | "desc";
    },
  ) {
    try {
      return await db.query.contactListsTable.findFirst({
        where: and(eq(contactListsTable.id, id)),
        columns: options?.serialize
          ? {
              id: true,
              title: true,
              description: true,
              organizerId: true,
              createdAt: true,
              stats: true,
            }
          : undefined,
        with: {
          contacts: options?.withContacts
            ? {
                where: options?.searchQuery?.trim()
                  ? or(
                      ilike(contactListsContactsTable.firstName, `%${options.searchQuery}%`),
                      ilike(contactListsContactsTable.lastName, `%${options.searchQuery}%`),
                      ilike(contactListsContactsTable.email, `%${options.searchQuery}%`),
                      ilike(contactListsContactsTable.phone, `%${options.searchQuery}%`),
                      // Search combined full name
                      ilike(
                        sql`COALESCE(${contactListsContactsTable.firstName}, '') || ' ' || COALESCE(${contactListsContactsTable.lastName}, '')`,
                        `%${options.searchQuery}%`,
                      ),
                    )
                  : undefined,
                columns: options?.serialize
                  ? {
                      id: true,
                      firstName: true,
                      lastName: true,
                      email: true,
                      phone: true,
                      createdAt: true,
                    }
                  : undefined,
                orderBy: (contacts, { desc, asc }) => {
                  const sortBy = options?.sortBy || "firstName";
                  const sortOrder = options?.sortOrder || "asc";

                  // Log the sorting parameters for debugging
                  logger.info("Applying sorting to contact list contacts", {
                    module: "marketing",
                    action: "service:getById:sorting",
                    sortBy,
                    sortOrder,
                  });

                  // Map sortBy to actual table columns and apply sorting
                  switch (sortBy) {
                    case "firstName":
                      return sortOrder === "asc"
                        ? [asc(contacts.firstName)]
                        : [desc(contacts.firstName)];
                    case "lastName":
                      return sortOrder === "asc"
                        ? [asc(contacts.lastName)]
                        : [desc(contacts.lastName)];
                    case "email":
                      return sortOrder === "asc" ? [asc(contacts.email)] : [desc(contacts.email)];
                    case "phone":
                      return sortOrder === "asc" ? [asc(contacts.phone)] : [desc(contacts.phone)];
                    case "createdAt":
                      return sortOrder === "asc"
                        ? [asc(contacts.createdAt)]
                        : [desc(contacts.createdAt)];
                    default:
                      return [asc(contacts.firstName)];
                  }
                },
              }
            : undefined,
        },
      });
    } catch (err) {
      logger.error("Error fetching contact list by ID", {
        error: err,
        id,
        options,
        module: "marketing",
        action: "service:contactLists:getById",
      });

      throw err;
    }
  }

  /**
   * Update a contact list's title and description.
   * @param id The ID of the contact list to update.
   * @param payload The fields to update.
   */
  export async function update(id: string, payload: { title?: string; description?: string }) {
    try {
      const [updatedContactList] = await db
        .update(contactListsTable)
        .set({
          title: payload.title,
          description: payload.description,
          updatedAt: new Date(),
        })
        .where(and(eq(contactListsTable.id, id), isNull(contactListsTable.deletedAt)))
        .returning();

      if (!updatedContactList) {
        throw new Error("Contact list not found or has been deleted");
      }

      logger.audit("Contact list updated", {
        contactListId: id,
        payload,
        module: "marketing",
        action: "service:contactLists:update",
      });

      return updatedContactList;
    } catch (err) {
      logger.error("Error updating contact list", {
        error: err,
        id,
        payload,
        module: "marketing",
        action: "service:contactLists:update",
      });

      throw err;
    }
  }

  /**
   * Delete a contact list by its ID.
   * @param contactListId The ID of the contact list to delete.
   */
  export async function deleteById(contactListId: string) {
    try {
      const [deletedContactList] = await db
        .update(contactListsTable)
        .set({
          deletedAt: new Date(),
        })
        .where(and(eq(contactListsTable.id, contactListId), isNull(contactListsTable.deletedAt)))
        .returning();

      logger.audit("Contact list deleted", {
        contactListId,
        module: "marketing",
        action: "service:contactLists:delete",
      });

      return deletedContactList;
    } catch (err) {
      logger.error("Error deleting contact list", {
        error: err,
        contactListId,
        module: "marketing",
        action: "service:contactLists:delete",
      });

      throw err;
    }
  }

  /**
   * Add multiple contacts to a contact list in bulk.
   * @param contactListId The ID of the contact list.
   * @param contacts Array of contacts to add.
   */
  export async function addContacts(
    contactListId: string,
    contacts: Omit<NewContactListContact, "contactListId">[],
  ) {
    try {
      const result = await db.transaction(async (tx) => {
        // Insert new contacts
        const newContacts = await tx
          .insert(contactListsContactsTable)
          .values(
            contacts.map((contact) => ({
              contactListId,
              userId: contact.userId || null,
              organizerCustomerId: contact.organizerCustomerId || null,
              firstName: contact.firstName,
              lastName: contact.lastName,
              email: contact.email || null,
              phone: contact.phone || null,
            })),
          )
          .returning();

        // Update stats - get current count and add new contacts
        const currentStats = await tx.query.contactListsTable.findFirst({
          where: eq(contactListsTable.id, contactListId),
          columns: { stats: true },
        });

        const updatedStats = {
          totalContacts: (currentStats?.stats?.totalContacts || 0) + contacts.length,
          totalSubscribed: (currentStats?.stats?.totalSubscribed || 0) + contacts.length,
        };

        await tx
          .update(contactListsTable)
          .set({
            stats: updatedStats,
            updatedAt: new Date(),
          })
          .where(eq(contactListsTable.id, contactListId));

        return { newContacts, updatedStats };
      });

      logger.audit("Contacts added to contact list", {
        contactListId,
        contactsCount: contacts.length,
        module: "marketing",
        action: "service:contactLists:addContacts",
      });

      return result;
    } catch (err) {
      logger.error("Error adding contacts to contact list", {
        error: err,
        contactListId,
        contactsCount: contacts.length,
        module: "marketing",
        action: "service:contactLists:addContacts",
      });

      throw err;
    }
  }

  /**
   * Remove multiple contacts from a contact list in bulk.
   * @param contactListId The ID of the contact list.
   * @param contactIds Array of contact IDs to remove.
   */
  export async function removeContacts(contactListId: string, contactIds: string[]) {
    try {
      const result = await db.transaction(async (tx) => {
        // Get contacts to be deleted to calculate stats
        await tx.query.contactListsContactsTable.findMany({
          where: and(
            eq(contactListsContactsTable.contactListId, contactListId),
            inArray(contactListsContactsTable.id, contactIds),
          ),
        });

        // Delete the contacts
        const deletedContacts = await tx
          .delete(contactListsContactsTable)
          .where(
            and(
              eq(contactListsContactsTable.contactListId, contactListId),
              inArray(contactListsContactsTable.id, contactIds),
            ),
          )
          .returning();

        // Update stats - subtract deleted contacts
        const currentStats = await tx.query.contactListsTable.findFirst({
          where: eq(contactListsTable.id, contactListId),
          columns: { stats: true },
        });

        const updatedStats = {
          totalContacts: (currentStats?.stats?.totalContacts || 0) - deletedContacts.length,
          totalSubscribed: (currentStats?.stats?.totalSubscribed || 0) - deletedContacts.length,
        };

        await tx
          .update(contactListsTable)
          .set({
            stats: updatedStats,
            updatedAt: new Date(),
          })
          .where(eq(contactListsTable.id, contactListId));

        return { deletedContacts, updatedStats };
      });

      logger.audit("Contacts removed from contact list", {
        contactListId,
        contactsCount: result.deletedContacts.length,
        module: "marketing",
        action: "service:contactLists:removeContacts",
      });

      return result;
    } catch (err) {
      logger.error("Error removing contacts from contact list", {
        error: err,
        contactListId,
        contactIds,
        module: "marketing",
        action: "service:contactLists:removeContacts",
      });

      throw err;
    }
  }

  /**
   * Update a single contact in a contact list.
   * @param contactId The ID of the contact to update.
   * @param payload The fields to update.
   */
  export async function updateContact(
    contactId: string,
    payload: {
      firstName?: string;
      lastName?: string;
      email?: string;
      phone?: string;
    },
  ) {
    try {
      const [updatedContact] = await db
        .update(contactListsContactsTable)
        .set({
          firstName: payload.firstName,
          lastName: payload.lastName,
          email: payload.email,
          phone: payload.phone,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(contactListsContactsTable.id, contactId),
            isNull(contactListsContactsTable.deletedAt),
          ),
        )
        .returning();

      logger.audit("Contact list contact updated", {
        contactId,
        payload,
        module: "marketing",
        action: "service:contactLists:updateContact",
      });

      return updatedContact;
    } catch (err) {
      logger.error("Error updating contact list contact", {
        error: err,
        contactId,
        payload,
        module: "marketing",
        action: "service:contactLists:updateContact",
      });

      throw err;
    }
  }
}
