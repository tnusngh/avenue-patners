import { and, eq, isNull } from "drizzle-orm";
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
              name: contact.name,
              email: contact.email || null,
              phone: contact.phone || null,
              isSubscribed: true,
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
  export async function getByOrganizerId(organizerId: string, options?: { serialize?: boolean }) {
    try {
      return await db.query.contactListsTable.findMany({
        where: and(
          eq(contactListsTable.organizerId, organizerId),
          isNull(contactListsTable.deletedAt),
        ),

        columns: options?.serialize
          ? {
              id: true,
              title: true,
              description: true,
              createdAt: true,
              stats: true,
            }
          : undefined,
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
    options?: { serialize?: boolean; withContacts?: boolean },
  ) {
    try {
      return await db.query.contactListsTable.findFirst({
        where: and(eq(contactListsTable.id, id), isNull(contactListsTable.deletedAt)),
        columns: options?.serialize
          ? {
              id: true,
              title: true,
              description: true,
              createdAt: true,
              stats: true,
            }
          : undefined,
        with: {
          contacts: options?.withContacts
            ? {
                columns: options?.serialize
                  ? {
                      name: true,
                      email: true,
                      phone: true,
                      isSubscribed: true,
                    }
                  : undefined,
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
}
