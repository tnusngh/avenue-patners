import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { CampaignService } from "@/db/services/campaign.service";
import { ContactListsService } from "@/db/services/contact-lists.service";
import { EventTicketTransactionService } from "@/db/services/event-ticket-transaction.service";
import { Mailer } from "@/lib/mailer";
import { CampaignStatus, CampaignType } from "@/db/schema";
import OpenPhone from "@/lib/open-phone";
import { env } from "@/config/env";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";
import { UnsubscribesService } from "@/db/services/unsubscribes.service";
import { EventTicketCartService } from "@/db/services/event-ticket-cart.service";

/**
 * Background function to process campaign emails and SMS
 */
async function processCampaignInBackground(
  campaignId: string,
  organizerId: string,
  campaign: any,
  contactLists: any[],
  events: any[],
) {
  try {
    const mailer = new Mailer();
    const openPhone = new OpenPhone(env.OPENPHONE_FROM_NUMBER, env.OPENPHONE_USER_ID);
    let mailSentCount = 0;
    let smsSentCount = 0;
    let mailFailedCount = 0;

    // Collect all unique contacts for deduplication
    const uniqueEmails = new Set<string>();
    const uniquePhones = new Set<string>();
    const emailTasks: Promise<boolean>[] = [];
    const smsTasks: Promise<any>[] = [];

    // Process contact lists
    for (const contactList of contactLists) {
      const listFromDb = await ContactListsService.getById(contactList.id, {
        withContacts: true,
      });

      if (!listFromDb) {
        logger.error(`No contacts found in contact list ${contactList.id}`, {
          module: "marketing",
          action: "processCampaignInBackground",
          campaignId,
          organizerId,
        });
        continue;
      }

      for (const contact of listFromDb.contacts) {
        // Check if contact is unsubscribed
        const unsubscribes = await UnsubscribesService.getByContactId(contact.id);
        const isUnsubscribed = unsubscribes.some(
          (u) => u.campaignId === campaign.id || u.organizerId === organizerId,
        );
        if (isUnsubscribed) continue;

        if (campaign.type === CampaignType.EMAIL && contact.email) {
          const email = contact.email.toLowerCase().trim();
          if (!uniqueEmails.has(email)) {
            uniqueEmails.add(email);
            // Add to email queue
            const emailTask = mailer.sendMail({
              to: email,
              subject: campaign.subject,
              html: campaign.content,
            });
            emailTasks.push(emailTask);
          }
        }

        if (campaign.type === CampaignType.SMS && contact.phone) {
          const phone = contact.phone.trim();
          if (!uniquePhones.has(phone)) {
            uniquePhones.add(phone);
            const smsTask = openPhone.sendTextMessage(phone, {
              content: campaign.content,
              inboxStatus: "done",
            });
            smsTasks.push(smsTask);
          }
        }
      }
    }

    // Process event customers (only for email campaigns)
    if (campaign.type === CampaignType.EMAIL && events && events.length > 0) {
      logger.info(`Processing ${events.length} events for email campaign ${campaignId}`, {
        module: "marketing",
        action: "processCampaignInBackground",
        campaignId,
        eventCount: events.length,
      });

      for (const event of events) {
        try {
          // Check if this event should include abandoned carts
          const includeAbandonedCarts = event.includeAbandonedCarts === true;

          if (includeAbandonedCarts) {
            // Get both completed transactions AND abandoned carts
            const [completedTransactions, abandonedCarts] = await Promise.all([
              // Get completed transactions
              EventTicketTransactionService.getByEventId(event.id, {
                withUsers: true,
                transactionStatusFilter: "completed_only",
              }),
              // Get abandoned carts (PENDING status, no transactions)
              EventTicketCartService.getAbandonedCartsByEventId(event.id),
            ]);

            let eventEmailCount = 0;
            let abandonedCartEmailCount = 0;

            // Process completed transactions
            for (const tx of completedTransactions.transactions) {
              const email = tx.customerEmail || tx.customer?.email;
              if (email) {
                const normalizedEmail = email.toLowerCase().trim();
                if (!uniqueEmails.has(normalizedEmail)) {
                  uniqueEmails.add(normalizedEmail);
                  eventEmailCount++;

                  // Add to email queue
                  const emailTask = mailer.sendMail({
                    to: normalizedEmail,
                    subject: campaign.subject,
                    html: campaign.content,
                  });
                  emailTasks.push(emailTask);
                }
              }
            }

            // Process abandoned carts
            for (const cart of abandonedCarts as any[]) {
              if (cart.customer?.email) {
                const normalizedEmail = cart.customer.email.toLowerCase().trim();
                if (!uniqueEmails.has(normalizedEmail)) {
                  uniqueEmails.add(normalizedEmail);
                  eventEmailCount++;
                  abandonedCartEmailCount++;

                  // Add to email queue
                  const emailTask = mailer.sendMail({
                    to: normalizedEmail,
                    subject: campaign.subject,
                    html: campaign.content,
                  });
                  emailTasks.push(emailTask);
                }
              }
            }

            logger.info(
              `Processed event ${event.id} with abandoned carts for campaign ${campaignId}`,
              {
                module: "marketing",
                action: "processCampaignInBackground",
                campaignId,
                eventId: event.id,
                eventName: event.name,
                completedTransactions: completedTransactions.transactions.length,
                abandonedCarts: abandonedCarts.length,
                uniqueEmailsAdded: eventEmailCount,
                abandonedCartEmails: abandonedCartEmailCount,
                includeAbandonedCarts: true,
              },
            );
          } else {
            // Only get completed transactions (no abandoned carts)
            const { transactions } = await EventTicketTransactionService.getByEventId(event.id, {
              withUsers: true,
              transactionStatusFilter: "completed_only",
            });

            let eventEmailCount = 0;

            for (const tx of transactions) {
              const email = tx.customerEmail || tx.customer?.email;
              if (email) {
                const normalizedEmail = email.toLowerCase().trim();
                if (!uniqueEmails.has(normalizedEmail)) {
                  uniqueEmails.add(normalizedEmail);
                  eventEmailCount++;

                  // Add to email queue
                  const emailTask = mailer.sendMail({
                    to: normalizedEmail,
                    subject: campaign.subject,
                    html: campaign.content,
                  });
                  emailTasks.push(emailTask);
                }
              }
            }

            logger.info(
              `Processed event ${event.id} without abandoned carts for campaign ${campaignId}`,
              {
                module: "marketing",
                action: "processCampaignInBackground",
                campaignId,
                eventId: event.id,
                eventName: event.name,
                totalTransactions: transactions.length,
                uniqueEmailsAdded: eventEmailCount,
                includeAbandonedCarts: false,
              },
            );
          }
        } catch (error) {
          logger.error(`Failed to process event ${event.id} for campaign ${campaignId}`, {
            module: "marketing",
            action: "processCampaignInBackground",
            error,
            campaignId,
            eventId: event.id,
            eventName: event.name,
          });
        }
      }
    }

    // Log summary of contact collection
    logger.info(`Contact collection completed for campaign ${campaignId}`, {
      module: "marketing",
      action: "processCampaignInBackground",
      campaignId,
      campaignType: campaign.type,
      totalUniqueEmails: uniqueEmails.size,
      totalUniquePhones: uniquePhones.size,
      totalEmailTasks: emailTasks.length,
      totalSmsTasks: smsTasks.length,
      eventsProcessed: events.length,
      includeAbandonedCartsEnabled: events.some((e) => e.includeAbandonedCarts === true),
    });

    // Execute email tasks (they will be queued and rate-limited)
    if (emailTasks.length > 0) {
      logger.info(`Sending ${emailTasks.length} emails for campaign ${campaignId}`, {
        module: "marketing",
        action: "processCampaignInBackground",
        campaignId,
      });

      // Process emails with proper error handling
      const emailResults = await Promise.allSettled(emailTasks);
      emailResults.forEach((result) => {
        if (result.status === "fulfilled" && result.value === true) {
          mailSentCount++;
        } else {
          mailFailedCount++;
          logger.error("Email failed to send", {
            module: "marketing",
            action: "processCampaignInBackground",
            error: result.status === "rejected" ? result.reason : "Email sending returned false",
            campaignId,
          });
        }
      });
    }

    // Execute SMS tasks with limited concurrency
    if (smsTasks.length > 0) {
      logger.info(`Sending ${smsTasks.length} SMS for campaign ${campaignId}`, {
        module: "marketing",
        action: "processCampaignInBackground",
        campaignId,
      });
      const smsResults = await Promise.allSettled(smsTasks);
      smsResults.forEach((result) => {
        if (result.status === "fulfilled") {
          smsSentCount++;
        } else {
          logger.error("SMS failed to send", {
            module: "marketing",
            action: "processCampaignInBackground",
            error: result.reason,
            campaignId,
          });
        }
      });
    }

    // Update campaign stats after processing
    await CampaignService.update(campaign.id, {
      stats: {
        emailsSent: (campaign.stats?.emailsSent || 0) + mailSentCount,
        smsSent: (campaign.stats?.smsSent || 0) + smsSentCount,
      },
      status: CampaignStatus.SENT,
      sentAt: new Date(),
      updatedAt: new Date(),
    });

    logger.info(`Campaign ${campaignId} processing completed`, {
      module: "marketing",
      action: "processCampaignInBackground",
      campaignId,
      stats: {
        emailsSent: mailSentCount,
        emailsFailed: mailFailedCount,
        smsSent: smsSentCount,
      },
    });
  } catch (error) {
    logger.error("Error processing campaign in background", {
      module: "marketing",
      action: "processCampaignInBackground",
      error,
      campaignId,
      organizerId,
    });

    // Update campaign status to failed
    try {
      await CampaignService.update(campaignId, {
        status: "failed" as any,
        updatedAt: new Date(),
      });
    } catch (updateError) {
      logger.error("Failed to update campaign status after error", {
        module: "marketing",
        action: "processCampaignInBackground",
        error: updateError,
        campaignId,
      });
    }
  }
}

export const postTriggerMarketingCampaignHandler = factory.createHandlers(
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid("Please provide a valid organizer ID"),
    }),
  ),
  PermissionGuards.marketing.campaigns.trigger(),
  customZValidator(
    "json",
    z.object({
      campaignId: z.string().uuid("Please provide a valid campaign ID"),
    }),
  ),
  async (c) => {
    const { organizerId } = c.req.valid("param");
    const { campaignId } = c.req.valid("json");

    try {
      const campaign = await CampaignService.getById(campaignId);

      if (!campaign) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: "Campaign not found",
          }),
        });
      }

      if (campaign.status === CampaignStatus.SENT || (campaign.status as string) === "processing") {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message:
              campaign.status === CampaignStatus.SENT
                ? "Campaign has already been sent"
                : "Campaign is currently being processed",
          }),
        });
      }

      const contactLists = campaign.contactLists;
      const events = campaign.events || [];

      if (!contactLists || contactLists.length === 0) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "No contact lists associated with this campaign",
          }),
        });
      }

      // Update campaign status to processing immediately
      await CampaignService.update(campaign.id, {
        status: "processing" as any,
        updatedAt: new Date(),
      });

      // Start background processing (don't await)
      processCampaignInBackground(campaignId, organizerId, campaign, contactLists, events).catch(
        (error) => {
          logger.error("Unhandled error in background campaign processing", {
            module: "marketing",
            action: "handler:postTriggerMarketingCampaignHandler",
            error,
            campaignId,
            organizerId,
          });
        },
      );

      logger.info(`Campaign ${campaignId} queued for background processing`, {
        module: "marketing",
        action: "handler:postTriggerMarketingCampaignHandler",
        campaignId,
        organizerId,
      });

      // Return immediately with success message
      return c.json({
        message: "Campaign has been queued for sending and will be processed in the background",
        campaignId,
        status: "processing",
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error triggering marketing campaign", {
        module: "marketing",
        error: err,
        action: "handler:postTriggerMarketingCampaignHandler",
        organizerId,
        campaignId,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
