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
        action: "service:contact-lists:create",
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
}
