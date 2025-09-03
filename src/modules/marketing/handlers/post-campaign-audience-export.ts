import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { z } from "zod";
import { EventTicketTransactionService } from "@/db/services/event-ticket-transaction.service";
import { EventTicketCartService } from "@/db/services/event-ticket-cart.service";
import { CampaignService } from "@/db/services/campaign.service";
import { ContactListsService } from "@/db/services/contact-lists.service";
import PDFDocument from "pdfkit";
import { CampaignType } from "@/db/schema/marketing/campaign.db";
import { CampaignEventTargetAudience } from "@/db/schema/marketing/campaign_events.db";

export const postCampaignAudienceExportHandler = factory.createHandlers(
  customZValidator(
    "json",
    z.object({
      organizerId: z.string().uuid(),
      campaignIds: z.array(z.string().uuid()).optional(),
      contactListIds: z.array(z.string().uuid()).optional(),
      eventIds: z.array(z.string().uuid()).optional(),
    }),
  ),
  customZValidator(
    "query",
    z.object({
      type: z.enum(["csv", "pdf"]),
    }),
  ),
  PermissionGuards.marketing.campaigns.read(),
  async (c) => {
    try {
      const { organizerId, campaignIds, contactListIds, eventIds } = c.req.valid("json");
      const { type } = c.req.valid("query");

      // Validate that at least one array is provided
      if (!campaignIds?.length && !contactListIds?.length && !eventIds?.length) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "At least one of campaignIds, contactListIds, or eventIds must be provided",
          }),
        });
      }

      // Collect audience data from all sources
      const audienceData = await collectAudienceData(organizerId, {
        campaignIds,
        contactListIds,
        eventIds,
      });

      if (type === "pdf") {
        const doc = new PDFDocument({ margin: 50 });
        const chunks: Buffer[] = [];

        doc.on("data", (chunk) => chunks.push(chunk));

        return new Promise<Response>((resolve) => {
          doc.on("end", () => {
            const pdfBuffer = Buffer.concat(chunks);
            resolve(
              c.body(pdfBuffer, 200, {
                "Content-Type": "application/pdf",
                "Content-Disposition": 'attachment; filename="campaign-audience.pdf"',
              }),
            );
          });

          // PDF Header
          doc.fontSize(20).text("Campaign Audience Export", 50, 50);
          doc.fontSize(12).text(`Total Contacts: ${audienceData.totalContacts}`, 50, 80);
          doc.fontSize(10).text(`Generated on: ${new Date().toLocaleString()}`, 50, 100);

          // Table headers
          const tableTop = 130;
          const itemHeight = 20;
          const pageHeight = 700;
          let currentY = tableTop;
          let pageNumber = 1;

          // Table headers
          doc.fontSize(10).font("Helvetica-Bold");
          doc.text("Name", 50, currentY);
          doc.text("Email", 200, currentY);
          doc.text("Phone", 350, currentY);
          doc.text("Source", 450, currentY);

          // Draw header line
          doc
            .moveTo(50, currentY + 15)
            .lineTo(550, currentY + 15)
            .stroke();
          currentY += 25;

          // Add page number to first page
          doc.fontSize(10).text(`Page ${pageNumber}`, 50, pageHeight + 20);

          // Table data
          doc.font("Helvetica").fontSize(9);
          audienceData.contacts.forEach((contact) => {
            // Check if we need a new page
            if (currentY > pageHeight) {
              doc.addPage();
              pageNumber++;
              currentY = 50;

              // Add page number to new page
              doc.fontSize(10).text(`Page ${pageNumber}`, 50, pageHeight + 20);
            }

            const name = `${contact.firstName || ""} ${contact.lastName || ""}`.trim() || "N/A";
            const email = contact.email || "N/A";
            const phone = contact.phone || "N/A";
            const source = contact.source || "N/A";

            doc.text(name, 50, currentY);
            doc.text(email, 200, currentY);
            doc.text(phone, 350, currentY);
            doc.text(source, 450, currentY);

            currentY += itemHeight;
          });

          doc.end();
        });
      }

      if (type === "csv") {
        // CSV Header
        const csvHeaders = ["Name", "Email", "Phone", "Source"];

        // CSV Data rows
        const csvRows = audienceData.contacts.map((contact) => {
          const name = `${contact.firstName || ""} ${contact.lastName || ""}`.trim() || "N/A";
          const email = contact.email || "N/A";
          const phone = contact.phone || "N/A";
          const source = contact.source || "N/A";

          return [name, email, phone, source];
        });

        // Combine headers and data
        const csvContent = [csvHeaders, ...csvRows]
          .map((row) => row.map((field) => `"${field.toString().replace(/"/g, '""')}"`).join(","))
          .join("\n");

        // Add metadata at the top
        const csvWithMetadata = [
          `# Campaign Audience Export`,
          `# Generated on: ${new Date().toLocaleString()}`,
          `# Total Contacts: ${audienceData.totalContacts}`,
          ``,
          csvContent,
        ].join("\n");

        return c.body(csvWithMetadata, 200, {
          "Content-Type": "text/csv",
          "Content-Disposition": 'attachment; filename="campaign-audience.csv"',
        });
      }

      return c.json({
        message: "Campaign audience exported successfully",
        payload: {
          totalContacts: audienceData.totalContacts,
          contacts: audienceData.contacts,
        },
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error exporting campaign audience", {
        module: "marketing",
        action: "handler:postOrganizerCampaignAudienceExportHandler",
        error: err,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);

/**
 * Add contact to the deduplicated collection
 * Uses the same deduplication logic as campaign creation
 */
function addContactToCollection(
  contact: any,
  source: string,
  mergedEmails: Set<string>,
  mergedPhones: Set<string>,
  contactDetails: Map<string, any>,
) {
  // Create unique key for deduplication - prefer email, fallback to phone, then name
  const email = contact.email ? contact.email.toLowerCase().trim() : null;
  const phone = contact.phone ? contact.phone.trim() : null;
  const uniqueKey = email || phone || `${contact.firstName}-${contact.lastName}`;

  // Check if we already have this contact
  if (!contactDetails.has(uniqueKey)) {
    // Add to email/phone sets for counting
    if (email) mergedEmails.add(email);
    if (phone) mergedPhones.add(phone);

    contactDetails.set(uniqueKey, {
      ...contact,
      source,
    });
  }
}

/**
 * Collect audience data from campaigns, contact lists, and events
 * Uses the same deduplication logic as campaign creation
 */
async function collectAudienceData(
  organizerId: string,
  options: {
    campaignIds?: string[];
    contactListIds?: string[];
    eventIds?: string[];
  },
) {
  // Use Sets for deduplication, same as campaign creation logic
  const mergedEmails = new Set<string>();
  const mergedPhones = new Set<string>();
  const contactDetails = new Map<string, any>(); // Store full contact details by unique key

  // 1. Collect from campaigns
  if (options.campaignIds?.length) {
    for (const campaignId of options.campaignIds) {
      try {
        const campaign = await CampaignService.getById(campaignId);

        if (!campaign || campaign.organizerId !== organizerId) {
          continue; // Skip campaigns not belonging to this organizer
        }

        // Process contact list contacts from campaign
        for (const contactList of campaign.contactLists || []) {
          const contactListData = await ContactListsService.getById(contactList.id, {
            withContacts: true,
            serialize: true,
          });

          if (contactListData?.contacts) {
            for (const contact of contactListData.contacts) {
              addContactToCollection(
                contact,
                `Campaign: ${campaign.title}`,
                mergedEmails,
                mergedPhones,
                contactDetails,
              );
            }
          }
        }

        // Process event customers from campaign
        for (const event of campaign.events || []) {
          const eventCustomers = await getEventCustomers(
            event.id,
            event.targetAudience,
            campaign.type,
          );

          for (const customer of eventCustomers) {
            addContactToCollection(
              customer,
              `Campaign: ${campaign.title} - Event: ${event.name}`,
              mergedEmails,
              mergedPhones,
              contactDetails,
            );
          }
        }
      } catch (error) {
        logger.warn("Failed to get campaign data", {
          module: "marketing",
          action: "collectAudienceData:campaign",
          campaignId,
          error,
        });
      }
    }
  }

  // 2. Collect from contact lists directly
  if (options.contactListIds?.length) {
    for (const contactListId of options.contactListIds) {
      try {
        const contactList = await ContactListsService.getById(contactListId, {
          withContacts: true,
          serialize: true,
        });

        if (!contactList || contactList.organizerId !== organizerId) {
          continue; // Skip contact lists not belonging to this organizer
        }

        for (const contact of contactList.contacts || []) {
          addContactToCollection(
            contact,
            `Contact List: ${contactList.title}`,
            mergedEmails,
            mergedPhones,
            contactDetails,
          );
        }
      } catch (error) {
        logger.warn("Failed to get contact list data", {
          module: "marketing",
          action: "collectAudienceData:contactList",
          contactListId,
          error,
        });
      }
    }
  }

  // 3. Collect from events directly
  if (options.eventIds?.length) {
    for (const eventId of options.eventIds) {
      try {
        // Get event customers (completed transactions)
        const eventCustomers = await getEventCustomers(
          eventId,
          CampaignEventTargetAudience.CUSTOMERS,
          CampaignType.EMAIL, // Default to email for direct event export
        );

        for (const customer of eventCustomers) {
          addContactToCollection(
            customer,
            `Event: ${customer.eventName || eventId}`,
            mergedEmails,
            mergedPhones,
            contactDetails,
          );
        }
      } catch (error) {
        logger.warn("Failed to get event data", {
          module: "marketing",
          action: "collectAudienceData:event",
          eventId,
          error,
        });
      }
    }
  }

  // Calculate total contacts using same logic as campaign creation
  // Use the larger of the two sets (emails or phones) as total contacts
  const totalContacts = Math.max(mergedEmails.size, mergedPhones.size);

  // Convert contact details map to array
  const contacts = Array.from(contactDetails.values());

  return {
    totalContacts,
    contacts,
  };
}

/**
 * Get customers from an event based on target audience and campaign type
 */
async function getEventCustomers(
  eventId: string,
  targetAudience: CampaignEventTargetAudience,
  campaignType: CampaignType,
) {
  const isEmailCampaign = campaignType === CampaignType.EMAIL;
  const isSmsCampaign = campaignType === CampaignType.SMS;

  if (targetAudience === CampaignEventTargetAudience.ABANDONED_CARTS) {
    // Get abandoned carts
    const abandonedCarts = await EventTicketCartService.getAbandonedCartsByEventId(eventId);

    return abandonedCarts.map((cart: any) => ({
      firstName: cart.customer?.firstName || "N/A",
      lastName: cart.customer?.lastName || "N/A",
      email:
        isEmailCampaign && cart.customer?.email ? cart.customer.email.toLowerCase().trim() : null,
      phone: isSmsCampaign && cart.customer?.phoneNumber ? cart.customer.phoneNumber.trim() : null,
    }));
  } else {
    // Get completed transactions (customers)
    const { transactions } = await EventTicketTransactionService.getByEventId(eventId, {
      withUsers: true,
    });

    const uniqueCustomers = new Map();

    transactions.forEach((tx: any) => {
      if (tx.customer) {
        const key = tx.customer.id;
        if (!uniqueCustomers.has(key)) {
          uniqueCustomers.set(key, {
            firstName: tx.customer.firstName || "N/A",
            lastName: tx.customer.lastName || "N/A",
            email:
              isEmailCampaign && tx.customer.email ? tx.customer.email.toLowerCase().trim() : null,
            phone: isSmsCampaign && tx.customer.phoneNumber ? tx.customer.phoneNumber.trim() : null,
            eventName: tx.event?.name,
          });
        }
      }
    });

    return Array.from(uniqueCustomers.values());
  }
}
