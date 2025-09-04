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
import { EventService } from "@/db/services/event.service";
import PDFDocument from "pdfkit";
import { CampaignType } from "@/db/schema/marketing/campaign.db";
import { CampaignEventTargetAudience } from "@/db/schema/marketing/campaign_events.db";
import { format } from "date-fns";

// Helper function to generate filename with dates
function generateFilename(extension: string, fromDate?: Date, toDate?: Date) {
  let filename = "campaign-audience";
  if (fromDate || toDate) {
    const fromStr = fromDate ? format(fromDate, "MM-dd-yyyy") : "start";
    const toStr = toDate ? format(toDate, "MM-dd-yyyy") : "end";
    filename = `campaign-audience_${fromStr}_to_${toStr}`;
  }
  return `${filename}.${extension}`;
}

// Helper function to transform contact data
function transformContactData(contact: any) {
  const name = `${contact.firstName || ""} ${contact.lastName || ""}`.trim() || "N/A";
  const email = contact.email || "N/A";
  const phone = contact.phone || "N/A";
  const source = contact.source || "N/A";

  return {
    name,
    email,
    phone,
    source,
  };
}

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
        const doc = new PDFDocument({
          size: "LETTER",
          layout: "portrait",
        });
        const chunks: Buffer[] = [];

        doc.on("data", (chunk) => chunks.push(chunk));

        // Add page numbers on each page
        const pageWidth = 612; // Letter size width in portrait mode
        const pageHeight = 792; // Letter size height in portrait mode
        let pageNumber = 2; // Start from 2 since we'll add page 1 manually

        // Add page number to the first page
        doc.fontSize(8).text("Page 1", pageWidth - 60, pageHeight - 30, {
          align: "right",
        });

        doc.on("pageAdded", () => {
          // Add page number to the current page
          doc.fontSize(8).text(`Page ${pageNumber}`, pageWidth - 60, pageHeight - 30, {
            align: "right",
          });
          pageNumber++;
        });

        return new Promise<Response>((resolve) => {
          doc.on("end", () => {
            const pdfBuffer = Buffer.concat(chunks);

            resolve(
              c.body(pdfBuffer, 200, {
                "Content-Type": "application/pdf",
                "Content-Disposition": `attachment; filename="${generateFilename("pdf")}"`,
              }),
            );
          });

          // PDF Header
          const leftMargin = 15;
          const tableStartY = 120;

          // Header text (left-aligned) - using consistent font sizes
          doc.fontSize(16).text("Campaign Audience Report", leftMargin, 30);
          doc.fontSize(10).text(`Total Contacts: ${audienceData.totalContacts}`, leftMargin, 60);
          doc
            .fontSize(9)
            .text(`Generated on: ${format(new Date(), "MM/dd/yyyy hh:mm a")}`, leftMargin, 80);

          // Transform all contacts
          const transformedContacts = audienceData.contacts.map(transformContactData);

          // Prepare table data using shared logic
          const tableData = transformedContacts.map((c) => [c.name, c.email, c.phone, c.source]);

          // Create table with PDFKit native table functionality
          const tableDataWithHeaders = [["Name", "Email", "Phone", "Source"], ...tableData];

          doc.fontSize(8).table({
            data: tableDataWithHeaders,
            position: { x: leftMargin, y: tableStartY },
            columnStyles: [150, 200, 120, 120],
            rowStyles: (i) => {
              if (i === 0) {
                // Header row
                return {
                  backgroundColor: "#f0f0f0",
                  font: "Helvetica-Bold",
                  border: [0, 0, 1, 0],
                  borderColor: "black",
                  align: { x: "left", y: "center" },
                  minHeight: 40,
                };
              } else {
                // Data rows
                return {
                  font: "Helvetica",
                  border: [0, 0, 0.5, 0],
                  borderColor: "#ccc",
                  align: { x: "left", y: "center" },
                  minHeight: 30,
                };
              }
            },
          });

          doc.end();
        });
      }

      if (type === "csv") {
        // Transform all contacts
        const transformedContacts = audienceData.contacts.map(transformContactData);

        // CSV Header
        const csvHeaders = ["Name", "Email", "Phone", "Source"];

        // CSV Data rows using shared logic
        const csvRows = transformedContacts.map((c) => [c.name, c.email, c.phone, c.source]);

        // Combine headers and data
        const csvContent = [csvHeaders, ...csvRows]
          .map((row) => row.map((field) => `"${field.toString().replace(/"/g, '""')}"`).join(","))
          .join("\n");

        // Add metadata at the top
        const csvWithMetadata = [
          `# Campaign Audience Report`,
          `# Generated on: ${new Date().toLocaleString()}`,
          `# Total Contacts: ${audienceData.totalContacts}`,
          ``,
          csvContent,
        ].join("\n");

        return c.body(csvWithMetadata, 200, {
          "Content-Type": "text/csv",
          "Content-Disposition": `attachment; filename="${generateFilename("csv")}"`,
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
                `Contact List: ${contactList.title}`,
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
              `Event: ${event.name}`,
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
        // Get event details first to get the event name
        const event = await EventService.getById(eventId, { serialize: true });
        const eventName = event?.name || eventId;

        // Get event customers (completed transactions)
        const eventCustomers = await getEventCustomers(
          eventId,
          CampaignEventTargetAudience.CUSTOMERS,
          CampaignType.EMAIL, // Default to email for direct event export
        );

        for (const customer of eventCustomers) {
          addContactToCollection(
            customer,
            `Event: ${eventName}`,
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
