import logger from "@/lib/logger";
import { db } from "../connection";
import {
  campaignTable,
  type UpdateCampaign,
  type NewCampaign,
  CampaignStatus,
  CampaignType,
  type CampaignStats,
} from "../schema/marketing/campaign.db";
import { campaignContactListsTable } from "../schema/marketing/campaign_contact_lists.db";
import { contactListsTable } from "../schema/marketing/contact_lists.db";
import { eq, desc, asc, count, and, isNull, sql, inArray, or, ilike } from "drizzle-orm";
import { type DBTransaction } from "../schema";
import { EventTicketTransactionService } from "./event-ticket-transaction.service";
import {
  campaignEventsTable,
  CampaignEventTargetAudience,
} from "../schema/marketing/campaign_events.db";
import { eventsTable } from "../schema/event/events.db";
import { contactListsContactsTable } from "../schema/marketing/contact_lists_contacts.db";
import { EventTicketCartService } from "./event-ticket-cart.service";

type CreateCampaignPayload = NewCampaign & {
  contactListIds: string[];
  events: {
    eventId: string;
    targetAudience: CampaignEventTargetAudience;
  }[];
};

type UpdateCampaignPayload = UpdateCampaign & {
  contactListIds?: string[];
  events?: {
    eventId: string;
    targetAudience: CampaignEventTargetAudience;
  }[];
};

export namespace CampaignService {
  /**
   * @description Reusable method to calculate event customer counts for campaigns
   * @param eventIds Array of event IDs with targetAudience
   * @param campaignType Type of campaign (EMAIL or SMS)
   * @returns Array of event customer counts with emails and phones
   */
  export async function calculateEventCustomerCounts(
    eventIds: { eventId: string; targetAudience: CampaignEventTargetAudience }[],
    campaignType: CampaignType,
  ) {
    const isEmailCampaign = campaignType === CampaignType.EMAIL;
    const isSmsCampaign = campaignType === CampaignType.SMS;

    return await Promise.all(
      eventIds.map(async (event) => {
        try {
          if (isEmailCampaign) {
            if (event.targetAudience === CampaignEventTargetAudience.ABANDONED_CARTS) {
              // Get only abandoned carts (PENDING status, no transactions) but exclude customers
              // who have already bought tickets for this event
              const abandonedCarts = await EventTicketCartService.getAbandonedCartsByEventId(
                event.eventId,
              );

              const uniqueEmails = new Set<string>();
              abandonedCarts.forEach((cart: any) => {
                if (cart.customer?.email) {
                  uniqueEmails.add(cart.customer.email.toLowerCase().trim());
                }
              });

              return {
                eventId: event.eventId,
                totalCustomers: uniqueEmails.size,
                emails: Array.from(uniqueEmails),
                phones: [],
              };
            } else {
              // Only get completed transactions (customers)
              const { transactions } = await EventTicketTransactionService.getByEventId(
                event.eventId,
                {
                  withUsers: true,
                  transactionStatusFilter: "completed_only",
                },
              );

              const uniqueEmails = new Set(
                transactions
                  .map((tx) => tx.customerEmail || tx.customer?.email)
                  .filter((email) => email?.toLowerCase().trim()),
              );
              return {
                eventId: event.eventId,
                totalCustomers: uniqueEmails.size,
                emails: Array.from(uniqueEmails),
                phones: [],
              };
            }
          } else if (isSmsCampaign) {
            if (event.targetAudience === CampaignEventTargetAudience.ABANDONED_CARTS) {
              // For SMS campaigns with abandoned carts, get abandoned cart phone numbers
              // but exclude customers who have already bought tickets for this event
              const abandonedCarts = await EventTicketCartService.getAbandonedCartsByEventId(
                event.eventId,
              );

              const uniquePhones = new Set(
                abandonedCarts
                  .map((cart) => cart.customer?.phoneNumber)
                  .filter((phone) => phone?.trim()),
              );
              return {
                eventId: event.eventId,
                totalCustomers: uniquePhones.size,
                emails: [],
                phones: Array.from(uniquePhones),
              };
            } else {
              // For SMS campaigns with customers, get completed transaction phone numbers
              const { transactions } = await EventTicketTransactionService.getByEventId(
                event.eventId,
                {
                  withUsers: true,
                  transactionStatusFilter: "completed_only",
                },
              );

              const uniquePhones = new Set(
                transactions.map((tx) => tx.customer?.phoneNumber).filter((phone) => phone?.trim()),
              );
              return {
                eventId: event.eventId,
                totalCustomers: uniquePhones.size,
                emails: [],
                phones: Array.from(uniquePhones),
              };
            }
          }
          return { eventId: event.eventId, totalCustomers: 0, emails: [], phones: [] };
        } catch (error) {
          logger.warn("Failed to get customer count for event", {
            module: "marketing",
            action: "service:CampaignService:calculateEventCustomerCounts",
            eventId: event.eventId,
            error,
          });
          return {
            eventId: event.eventId,
            totalCustomers: 0,
            emails: [],
            phones: [],
          };
        }
      }),
    );
  }

  export async function create(payload: CreateCampaignPayload) {
    try {
      const newCampaign = await db.transaction(async (tx) => {
        // Calculate stats from contact lists
        let totalContacts = 0;
        let totalSubscribed = 0;
        const contactListEmails = new Set<string>();
        const contactListPhones = new Set<string>();
        const eventEmails = new Set<string>();
        const eventPhones = new Set<string>();
        const mergedEmails = new Set<string>();
        const mergedPhones = new Set<string>();

        const isEmailCampaign = payload.type === CampaignType.EMAIL;
        const isSmsCampaign = payload.type === CampaignType.SMS;

        if (payload.contactListIds.length > 0) {
          const contactLists = await tx.query.contactListsTable.findMany({
            where: inArray(contactListsTable.id, payload.contactListIds),
            columns: { stats: true },
          });

          // Aggregate stats from all contact lists
          contactLists.forEach((contactList) => {
            totalContacts += contactList.stats?.totalContacts || 0;
            totalSubscribed += contactList.stats?.totalSubscribed || 0;
          });

          // Extract actual contact info for proper deduplication
          try {
            const allContacts = await tx.query.contactListsContactsTable.findMany({
              where: inArray(contactListsContactsTable.contactListId, payload.contactListIds),
              columns: { email: true, phone: true },
            });

            allContacts.forEach((contact) => {
              if (isEmailCampaign && contact.email) {
                const email = contact.email.toLowerCase().trim();
                contactListEmails.add(email);
                mergedEmails.add(email);
              } else if (isSmsCampaign && contact.phone) {
                const phone = contact.phone.trim();
                contactListPhones.add(phone);
                mergedPhones.add(phone);
              }
            });
          } catch (error) {
            logger.error("Failed to fetch contact list contacts", {
              module: "marketing",
              action: "service:CampaignService:create:contactListContacts",
              error,
            });
          }
        }

        if (payload.events.length > 0) {
          // Calculate total customers for each event based on campaign type
          const eventCustomerCounts = await CampaignService.calculateEventCustomerCounts(
            payload.events,
            payload.type,
          );

          // Populate Sets and calculate final counts based on campaign type
          eventCustomerCounts.forEach((event) => {
            if (isEmailCampaign) {
              event.emails.forEach((email) => {
                eventEmails.add(email);
                mergedEmails.add(email);
              });
            } else if (isSmsCampaign) {
              event.phones.forEach((phone) => {
                eventPhones.add(phone);
                mergedPhones.add(phone);
              });
            }
          });

          // Update total contacts with deduplicated count based on campaign type
          if (isEmailCampaign) {
            totalContacts = mergedEmails.size;
          } else if (isSmsCampaign) {
            totalContacts = mergedPhones.size;
          }

          logger.info("Calculated customer counts for campaign events", {
            module: "marketing",
            action: "service:CampaignService:create:eventCustomerCount",
            campaignType: payload.type,
            eventCustomerCounts,
            totalEventCustomers: isEmailCampaign ? eventEmails.size : eventPhones.size,
            totalContactListCustomers: isEmailCampaign
              ? contactListEmails.size
              : contactListPhones.size,
            deduplicatedTotalContacts: totalContacts,
          });
        }

        // Determine initial stats based on campaign type
        const initialStats = {
          emailsSent: 0,
          smsSent: 0,
          totalContacts,
          totalSubscribed,
        };

        const [createdCampaign] = await tx
          .insert(campaignTable)
          .values({
            title: payload.title,
            description: payload.description,
            content: payload.content,
            organizerId: payload.organizerId,
            type: payload.type,
            subject: payload.subject,
            intention: payload.intention,
            stats: initialStats,
          })
          .returning();

        const campaignContactLists =
          payload.contactListIds.length > 0
            ? await tx
                .insert(campaignContactListsTable)
                .values(
                  payload.contactListIds.map((contactListId) => ({
                    campaignId: createdCampaign.id,
                    contactListId,
                  })),
                )
                .returning()
            : [];

        const campaignEvents =
          payload.events.length > 0
            ? await tx
                .insert(campaignEventsTable)
                .values(
                  payload.events.map((event) => ({
                    campaignId: createdCampaign.id,
                    eventId: event.eventId,
                    targetAudience: event.targetAudience,
                  })),
                )
                .returning()
            : [];

        return {
          ...createdCampaign,
          campaignContactLists,
          campaignEvents,
        };
      });

      logger.audit("Campaign created", {
        module: "marketing",
        action: "service:CampaignService:create",
        campaignId: newCampaign.id,
        organizerId: payload.organizerId,
      });

      return newCampaign;
    } catch (err) {
      logger.error("Error creating campaign", {
        module: "marketing",
        error: err,
        action: "service:CampaignService:create",
        payload,
      });

      throw err;
    }
  }

  export async function update(
    campaignId: string,
    payload: UpdateCampaignPayload,
    options?: {
      tx: DBTransaction;
    },
  ) {
    const queryBuilder = options?.tx || db;

    try {
      // Separate contactListIds and events from other updates
      const { contactListIds, events, ...campaignUpdates } = payload;

      // Prepare the update object
      const updateData = {
        ...campaignUpdates,
        ...(payload.stats && {
          stats: sql`COALESCE(${campaignTable.stats}, '{}'::jsonb) || ${JSON.stringify(payload.stats)}::jsonb`,
        }),
        updatedAt: new Date(),
      };

      // Check if campaign exists and can be updated
      const [existingCampaign] = await db
        .select()
        .from(campaignTable)
        .where(and(eq(campaignTable.id, campaignId), isNull(campaignTable.deletedAt)));

      if (!existingCampaign) {
        throw new Error("Campaign not found");
      }

      // Prevent updates on sent campaigns
      if (existingCampaign.status === CampaignStatus.SENT) {
        throw new Error("Cannot update a sent campaign");
      }

      // Update the campaign
      const [updatedCampaign] = await db
        .update(campaignTable)
        .set(updateData)
        .where(eq(campaignTable.id, campaignId))
        .returning();

      // Handle contact list IDs and events in a single transaction if either is provided
      if (contactListIds !== undefined || events !== undefined) {
        await queryBuilder.transaction(async (tx) => {
          // Handle contact list IDs if provided
          if (contactListIds !== undefined) {
            // Delete existing contact list associations
            await tx
              .delete(campaignContactListsTable)
              .where(eq(campaignContactListsTable.campaignId, campaignId));

            // Insert new contact list associations
            if (contactListIds.length > 0) {
              await tx.insert(campaignContactListsTable).values(
                contactListIds.map((contactListId) => ({
                  campaignId,
                  contactListId,
                })),
              );
            }
          }

          // Handle events if provided
          if (events !== undefined) {
            // Delete existing event associations
            await tx
              .delete(campaignEventsTable)
              .where(eq(campaignEventsTable.campaignId, campaignId));

            // Insert new event associations
            if (events.length > 0) {
              await tx.insert(campaignEventsTable).values(
                events.map((event) => ({
                  campaignId,
                  eventId: event.eventId,
                  targetAudience: event.targetAudience,
                })),
              );
            }
          }
        });
      }

      logger.audit("Campaign updated", {
        module: "marketing",
        action: "service:CampaignService:update",
        campaignId,
        organizerId: updatedCampaign.organizerId,
        payload,
      });

      return updatedCampaign;
    } catch (err) {
      logger.error("Error updating campaign", {
        module: "marketing",
        error: err,
        action: "service:CampaignService:update",
        campaignId,
        payload,
      });

      throw err;
    }
  }

  /**
   * Delete a specific contact list from a campaign
   * @param campaignId The campaign ID
   * @param contactListId The contact list ID to delete
   * @returns The deleted association
   */
  export async function deleteContactList(campaignId: string, contactListId: string) {
    try {
      // Remove the specific contact list association
      const [deletedAssociation] = await db
        .delete(campaignContactListsTable)
        .where(
          and(
            eq(campaignContactListsTable.campaignId, campaignId),
            eq(campaignContactListsTable.contactListId, contactListId),
          ),
        )
        .returning();

      if (!deletedAssociation) {
        throw new Error("Contact list not found in campaign");
      }

      // Update the campaign's updatedAt timestamp
      await db
        .update(campaignTable)
        .set({ updatedAt: new Date() })
        .where(eq(campaignTable.id, campaignId));

      logger.audit("Contact list deleted from campaign", {
        module: "marketing",
        action: "service:CampaignService:deleteContactList",
        campaignId,
        contactListId,
      });

      return deletedAssociation;
    } catch (err) {
      logger.error("Error deleting contact list from campaign", {
        module: "marketing",
        error: err,
        action: "service:CampaignService:deleteContactList",
        campaignId,
        contactListId,
      });

      throw err;
    }
  }

  /**
   * Delete a specific event from a campaign
   * @param campaignId The campaign ID
   * @param eventId The event ID to delete
   * @returns The deleted association
   */
  export async function deleteEvent(campaignId: string, eventId: string) {
    try {
      // Remove the specific event association
      const [deletedAssociation] = await db
        .delete(campaignEventsTable)
        .where(
          and(
            eq(campaignEventsTable.campaignId, campaignId),
            eq(campaignEventsTable.eventId, eventId),
          ),
        )
        .returning();

      if (!deletedAssociation) {
        throw new Error("Event not found in campaign");
      }

      // Update the campaign's updatedAt timestamp
      await db
        .update(campaignTable)
        .set({ updatedAt: new Date() })
        .where(eq(campaignTable.id, campaignId));

      logger.audit("Event deleted from campaign", {
        module: "marketing",
        action: "service:CampaignService:deleteEvent",
        campaignId,
        eventId,
      });

      return deletedAssociation;
    } catch (err) {
      logger.error("Error deleting event from campaign", {
        module: "marketing",
        error: err,
        action: "service:CampaignService:deleteEvent",
        campaignId,
        eventId,
      });

      throw err;
    }
  }

  /**
   * Add a specific contact list to a campaign
   * @param campaignId The campaign ID
   * @param contactListId The contact list ID to add
   * @returns The created association
   */
  export async function addContactList(campaignId: string, contactListId: string) {
    try {
      // Add the contact list association
      const [newAssociation] = await db
        .insert(campaignContactListsTable)
        .values({
          campaignId,
          contactListId,
        })
        .returning();

      // Update the campaign's updatedAt timestamp
      await db
        .update(campaignTable)
        .set({ updatedAt: new Date() })
        .where(eq(campaignTable.id, campaignId));

      logger.audit("Contact list added to campaign", {
        module: "marketing",
        action: "service:CampaignService:addContactList",
        campaignId,
        contactListId,
      });

      return newAssociation;
    } catch (err) {
      logger.error("Error adding contact list to campaign", {
        module: "marketing",
        error: err,
        action: "service:CampaignService:addContactList",
        campaignId,
        contactListId,
      });

      throw err;
    }
  }

  /**
   * Add a specific event to a campaign
   * @param campaignId The campaign ID
   * @param eventId The event ID to add
   * @param targetAudience The target audience for the event
   * @returns The created association
   */
  export async function addEvent(
    campaignId: string,
    eventId: string,
    targetAudience: CampaignEventTargetAudience,
  ) {
    try {
      // Add the event association
      const [newAssociation] = await db
        .insert(campaignEventsTable)
        .values({
          campaignId,
          eventId,
          targetAudience,
        })
        .returning();

      // Update the campaign's updatedAt timestamp
      await db
        .update(campaignTable)
        .set({ updatedAt: new Date() })
        .where(eq(campaignTable.id, campaignId));

      logger.audit("Event added to campaign", {
        module: "marketing",
        action: "service:CampaignService:addEvent",
        campaignId,
        eventId,
        targetAudience,
      });

      return newAssociation;
    } catch (err) {
      logger.error("Error adding event to campaign", {
        module: "marketing",
        error: err,
        action: "service:CampaignService:addEvent",
        campaignId,
        eventId,
        targetAudience,
      });

      throw err;
    }
  }

  /**
   * Get a specific contact list association for a campaign
   * @param campaignId The campaign ID
   * @param contactListId The contact list ID
   * @returns The association if it exists
   */
  export async function getContactListAssociation(campaignId: string, contactListId: string) {
    try {
      const [association] = await db
        .select()
        .from(campaignContactListsTable)
        .where(
          and(
            eq(campaignContactListsTable.campaignId, campaignId),
            eq(campaignContactListsTable.contactListId, contactListId),
          ),
        );

      return association || null;
    } catch (err) {
      logger.error("Error getting contact list association", {
        module: "marketing",
        error: err,
        action: "service:CampaignService:getContactListAssociation",
        campaignId,
        contactListId,
      });

      throw err;
    }
  }

  /**
   * Get a specific event association for a campaign
   * @param campaignId The campaign ID
   * @param eventId The event ID
   * @returns The association if it exists
   */
  export async function getEventAssociation(campaignId: string, eventId: string) {
    try {
      const [association] = await db
        .select()
        .from(campaignEventsTable)
        .where(
          and(
            eq(campaignEventsTable.campaignId, campaignId),
            eq(campaignEventsTable.eventId, eventId),
          ),
        );

      return association || null;
    } catch (err) {
      logger.error("Error getting event association", {
        module: "marketing",
        error: err,
        action: "service:CampaignService:getEventAssociation",
        campaignId,
        eventId,
      });

      throw err;
    }
  }

  export async function deleteById(campaignId: string) {
    try {
      const [deletedCampaign] = await db
        .update(campaignTable)
        .set({
          deletedAt: new Date(),
        })
        .where(and(eq(campaignTable.id, campaignId), isNull(campaignTable.deletedAt)))
        .returning();

      if (!deletedCampaign) {
        throw new Error("Campaign not found");
      }

      logger.audit("Campaign deleted", {
        module: "marketing",
        action: "service:CampaignService:deleteById",
        campaignId,
        organizerId: deletedCampaign.organizerId,
      });

      return deletedCampaign;
    } catch (err) {
      logger.error("Error deleting campaign", {
        module: "marketing",
        error: err,
        action: "service:CampaignService:deleteById",
        campaignId,
      });

      throw err;
    }
  }

  export async function getByOrganizerId(
    organizerId: string,
    options?: {
      serialize?: boolean;
      page?: number;
      limit?: number;
      searchQuery?: string;
      sortBy?: "createdAt" | "title" | "type" | "status";
      sortOrder?: "asc" | "desc";
    },
  ) {
    try {
      const { page = 1, limit = 10, serialize = false } = options || {};
      const offset = (page - 1) * limit;

      // Build where conditions
      const whereConditions = [
        eq(campaignTable.organizerId, organizerId),
        isNull(campaignTable.deletedAt),
      ];

      // Add search conditions if searchQuery is provided
      if (options?.searchQuery?.trim()) {
        const searchQuery = decodeURIComponent(options.searchQuery.trim());
        whereConditions.push(
          or(
            ilike(campaignTable.title, `%${searchQuery}%`),
            ilike(campaignTable.description, `%${searchQuery}%`),
            ilike(campaignTable.content, `%${searchQuery}%`),
          )!,
        );
      }

      // Build orderBy clause based on sortBy and sortOrder
      const sortBy = options?.sortBy || "createdAt";
      const sortOrder = options?.sortOrder || "desc";

      let orderByClause;
      switch (sortBy) {
        case "title":
          orderByClause =
            sortOrder === "asc" ? asc(campaignTable.title) : desc(campaignTable.title);
          break;
        case "type":
          orderByClause = sortOrder === "asc" ? asc(campaignTable.type) : desc(campaignTable.type);
          break;
        case "status":
          orderByClause =
            sortOrder === "asc" ? asc(campaignTable.status) : desc(campaignTable.status);
          break;
        case "createdAt":
        default:
          orderByClause =
            sortOrder === "asc" ? asc(campaignTable.createdAt) : desc(campaignTable.createdAt);
          break;
      }

      const campaigns = await db.query.campaignTable.findMany({
        columns: serialize
          ? {
              id: true,
              title: true,
              status: true,
              createdAt: true,
              type: true,
              stats: true,
              sentAt: true,
            }
          : undefined,
        where: and(...whereConditions),
        orderBy: orderByClause,
        limit,
        offset,
      });

      // Update stats for draft campaigns with latest event customer counts
      const updatedCampaigns = await Promise.all(
        campaigns.map(async (campaign) => {
          // Only update stats for draft campaigns
          if (campaign.status === CampaignStatus.DRAFT) {
            try {
              // Get campaign events to recalculate customer counts
              const campaignEvents = await db.query.campaignEventsTable.findMany({
                where: eq(campaignEventsTable.campaignId, campaign.id),
                columns: {
                  eventId: true,
                  targetAudience: true,
                },
              });

              // Get campaign contact lists to include in total count
              const campaignContactLists = await db.query.campaignContactListsTable.findMany({
                where: eq(campaignContactListsTable.campaignId, campaign.id),
                columns: {
                  contactListId: true,
                },
              });

              let totalContacts = 0;
              let totalSubscribed = 0;
              const contactListEmails = new Set<string>();
              const contactListPhones = new Set<string>();
              const eventEmails = new Set<string>();
              const eventPhones = new Set<string>();
              const mergedEmails = new Set<string>();
              const mergedPhones = new Set<string>();

              const isEmailCampaign = campaign.type === CampaignType.EMAIL;
              const isSmsCampaign = campaign.type === CampaignType.SMS;

              // Process contact lists
              if (campaignContactLists.length > 0) {
                const contactListIds = campaignContactLists.map((cl) => cl.contactListId);
                const contactLists = await db.query.contactListsTable.findMany({
                  where: inArray(contactListsTable.id, contactListIds),
                  columns: { id: true, stats: true },
                });

                // Aggregate stats
                contactLists.forEach((contactList) => {
                  totalContacts += contactList.stats?.totalContacts || 0;
                  totalSubscribed += contactList.stats?.totalSubscribed || 0;
                });

                // Extract contact info
                try {
                  const allContacts = await db.query.contactListsContactsTable.findMany({
                    where: inArray(contactListsContactsTable.contactListId, contactListIds),
                    columns: { email: true, phone: true },
                  });

                  allContacts.forEach((contact) => {
                    if (isEmailCampaign && contact.email) {
                      const email = contact.email.toLowerCase().trim();
                      contactListEmails.add(email);
                      mergedEmails.add(email);
                    } else if (isSmsCampaign && contact.phone) {
                      const phone = contact.phone.trim();
                      contactListPhones.add(phone);
                      mergedPhones.add(phone);
                    }
                  });
                } catch (error) {
                  logger.error("Failed to fetch contact list contacts", {
                    module: "marketing",
                    action: "service:CampaignService:getByOrganizerId:updateStats",
                    campaignId: campaign.id,
                    error,
                  });
                }
              }

              // Process events
              if (campaignEvents.length > 0) {
                const eventIds = campaignEvents.map((ce) => ce.eventId);
                const existingEvents = await db.query.eventsTable.findMany({
                  where: inArray(eventsTable.id, eventIds),
                  columns: { id: true, name: true },
                });

                if (existingEvents.length !== eventIds.length) {
                  logger.warn("Some campaign events no longer exist", {
                    module: "marketing",
                    action: "service:CampaignService:getByOrganizerId:updateStats",
                    campaignId: campaign.id,
                    expectedEvents: eventIds,
                    existingEvents: existingEvents.map((e) => e.id),
                  });
                }

                // Get event customer counts
                const eventCustomerCounts = await CampaignService.calculateEventCustomerCounts(
                  campaignEvents.map((ce) => ({
                    eventId: ce.eventId,
                    targetAudience: ce.targetAudience,
                  })),
                  campaign.type,
                );

                // Populate Sets and calculate final counts
                eventCustomerCounts.forEach((event) => {
                  if (isEmailCampaign) {
                    event.emails.forEach((email) => {
                      eventEmails.add(email);
                      mergedEmails.add(email);
                    });
                  } else if (isSmsCampaign) {
                    event.phones.forEach((phone) => {
                      eventPhones.add(phone);
                      mergedPhones.add(phone);
                    });
                  }
                });

                totalContacts = isEmailCampaign ? mergedEmails.size : mergedPhones.size;
                totalSubscribed = totalContacts;
              } else {
                // No events, only contact lists
                totalContacts = isEmailCampaign ? mergedEmails.size : mergedPhones.size;
              }

              // Update campaign stats with latest customer count (events + contact lists)
              const updatedStats = {
                ...campaign.stats,
                totalContacts,
                totalSubscribed,
              };

              try {
                // Update the campaign stats in the database
                await db
                  .update(campaignTable)
                  .set({
                    stats: updatedStats,
                    updatedAt: new Date(),
                  })
                  .where(eq(campaignTable.id, campaign.id));

                logger.info("Campaign stats updated successfully", {
                  module: "marketing",
                  action: "service:CampaignService:getByOrganizerId:updateStats",
                  campaignId: campaign.id,
                  oldStats: campaign.stats,
                  newStats: updatedStats,
                });

                // Return updated campaign with new stats
                return {
                  ...campaign,
                  stats: updatedStats,
                };
              } catch (updateError) {
                logger.error("Failed to update campaign stats in database", {
                  module: "marketing",
                  action: "service:CampaignService:getByOrganizerId:updateStats",
                  campaignId: campaign.id,
                  error: updateError,
                  attemptedStats: updatedStats,
                });

                // Return campaign with old stats if update fails
                return campaign;
              }
            } catch (error) {
              logger.error("Failed to update campaign stats", {
                module: "marketing",
                action: "service:CampaignService:getByOrganizerId:updateStats",
                campaignId: campaign.id,
                error,
              });

              // Return campaign with old stats if update fails
              return campaign;
            }
          }

          // For non-draft campaigns, return as is
          return campaign;
        }),
      );

      // Get campaign events and contact lists for all campaigns to return to frontend
      const campaignsWithDetails = await Promise.all(
        updatedCampaigns.map(async (campaign) => {
          // Get campaign events with targetAudience flag
          const campaignEvents = await db.query.campaignEventsTable.findMany({
            where: eq(campaignEventsTable.campaignId, campaign.id),
            columns: {
              eventId: true,
              targetAudience: true,
            },
            with: {
              event: {
                columns: {
                  id: true,
                  name: true,
                },
              },
            },
          });

          // Get campaign contact lists
          const campaignContactLists = await db.query.campaignContactListsTable.findMany({
            where: eq(campaignContactListsTable.campaignId, campaign.id),
            columns: {
              contactListId: true,
            },
            with: {
              contactList: {
                columns: {
                  id: true,
                  title: true,
                  description: true,
                  stats: true,
                },
              },
            },
          });

          // Extract events and contact lists from the nested relation structure
          const events = campaignEvents.map((ce) => ({
            id: ce.event.id,
            name: ce.event.name,
            targetAudience: ce.targetAudience,
          }));

          const contactLists = campaignContactLists.map((cl) => cl.contactList);

          return {
            ...campaign,
            events,
            contactLists,
          };
        }),
      );

      const totalCount = await db
        .select({ count: count() })
        .from(campaignTable)
        .where(and(eq(campaignTable.organizerId, organizerId), isNull(campaignTable.deletedAt)));

      return {
        campaigns: campaignsWithDetails,
        pagination: {
          page,
          limit,
          total: totalCount[0].count,
          totalPages: Math.ceil(totalCount[0].count / limit),
        },
      };
    } catch (err) {
      logger.error("Error fetching campaigns by organizer ID", {
        module: "marketing",
        error: err,
        action: "service:CampaignService:getByOrganizerId",
        organizerId,
        options,
      });

      throw err;
    }
  }

  export async function getById(
    campaignId: string,
    options?: {
      serialize?: boolean;
    },
  ) {
    try {
      const { serialize = false } = options || {};

      const campaign = await db.query.campaignTable.findFirst({
        columns: serialize
          ? {
              id: true,
              title: true,
              description: true,
              content: true,
              organizerId: true,
              status: true,
              stats: true,
              createdAt: true,
              updatedAt: true,
              type: true,
            }
          : undefined,
        where: and(eq(campaignTable.id, campaignId), isNull(campaignTable.deletedAt)),
        with: {
          campaignToContactLists: {
            columns: {},
            with: {
              contactList: {
                columns: {
                  id: true,
                  title: true,
                  description: true,
                  stats: true,
                },
              },
            },
          },
          campaignToEvents: {
            columns: {
              targetAudience: true,
            },
            with: {
              event: {
                columns: {
                  id: true,
                  name: true,
                  flyer: true,
                },
              },
            },
          },
        },
      });

      if (!campaign) {
        return null;
      }

      // Extract contact lists from the nested relation structure
      const contactLists = campaign.campaignToContactLists.map((rel) => rel.contactList);
      const events = campaign.campaignToEvents.map((rel) => ({
        id: rel.event.id,
        name: rel.event.name,
        targetAudience: rel.targetAudience,
        flyer: rel.event.flyer,
      }));

      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { campaignToContactLists, campaignToEvents, ...campaignData } = campaign; // eslint-disable-line @typescript-eslint/no-unused-vars

      const result = {
        ...campaignData,
        contactLists,
        events,
      };

      logger.info("Campaign fetched successfully", {
        module: "marketing",
        action: "service:CampaignService:getById",
        campaignId,
      });

      return result;
    } catch (err) {
      logger.error("Error fetching campaign by ID", {
        module: "marketing",
        error: err,
        action: "service:CampaignService:getById",
        campaignId,

        options,
      });

      throw err;
    }
  }

  /**
   * @description Atomically increment any stat value for a campaign
   * This prevents race conditions when multiple operations happen simultaneously
   *
   * @param campaignId - The ID of the campaign
   * @param statKey - The key of the stat to increment
   * @param incrementBy - The amount to increment by
   * @param options - Optional transaction instance
   * @returns The updated campaign
   */
  export async function incrementStat(
    campaignId: string,
    statKey: keyof CampaignStats,
    incrementBy: number,
    options?: {
      tx: DBTransaction;
    },
  ) {
    try {
      const queryBuilder = options?.tx ?? db;

      const [updatedCampaign] = await queryBuilder
        .update(campaignTable)
        .set({
          stats: sql`COALESCE(${campaignTable.stats}, '{}'::jsonb) || jsonb_build_object(${sql.raw(`'${statKey}'`)}, COALESCE((${campaignTable.stats}->>${sql.raw(`'${statKey}'`)})::numeric, 0) + ${incrementBy}::numeric)`,
          updatedAt: new Date(),
        })
        .where(eq(campaignTable.id, campaignId))
        .returning();

      logger.audit(
        `Campaign stat incremented: ${updatedCampaign.id} (${String(statKey)} +${incrementBy})`,
        {
          module: "marketing",
          action: "service:incrementStat",
          organizerId: updatedCampaign.organizerId,
          campaignId,
          statKey,
          incrementBy,
        },
      );

      return updatedCampaign;
    } catch (error) {
      logger.error("Error incrementing campaign stat:", {
        module: "marketing",
        action: "service:incrementStat",
        error: error,
        campaignId,
        statKey,
        incrementBy,
      });
      throw error;
    }
  }

  /**
   * @description Atomically decrement any stat value for a campaign
   * This prevents race conditions and ensures the count never goes below 0
   *
   * @param campaignId - The ID of the campaign
   * @param statKey - The key of the stat to decrement
   * @param decrementBy - The amount to decrement by
   * @param options - Optional transaction instance
   * @returns The updated campaign
   */
  export async function decrementStat(
    campaignId: string,
    statKey: keyof CampaignStats,
    decrementBy: number,
    options?: {
      tx: DBTransaction;
    },
  ) {
    try {
      const queryBuilder = options?.tx ?? db;

      const [updatedCampaign] = await queryBuilder
        .update(campaignTable)
        .set({
          stats: sql`COALESCE(${campaignTable.stats}, '{}'::jsonb) || jsonb_build_object(${sql.raw(`'${statKey}'`)}, GREATEST(COALESCE((${campaignTable.stats}->>${sql.raw(`'${statKey}'`)})::numeric, 0) - ${decrementBy}::numeric, 0))`,
          updatedAt: new Date(),
        })
        .where(eq(campaignTable.id, campaignId))
        .returning();

      logger.audit(
        `Campaign stat decremented: ${updatedCampaign.id} (${String(statKey)} -${decrementBy})`,
        {
          module: "marketing",
          action: "service:decrementStat",
          organizerId: updatedCampaign.organizerId,
          campaignId,
          statKey,
          decrementBy,
        },
      );

      return updatedCampaign;
    } catch (error) {
      logger.error("Error decrementing campaign stat:", {
        module: "marketing",
        action: "service:decrementStat",
        error: error,
        campaignId,
        statKey,
        decrementBy,
      });
      throw error;
    }
  }
}
