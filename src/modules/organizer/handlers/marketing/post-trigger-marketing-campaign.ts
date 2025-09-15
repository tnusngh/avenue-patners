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
import {
  type Campaign,
  CampaignEventTargetAudience,
  CampaignStatus,
  CampaignType,
} from "@/db/schema";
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
  campaign: Campaign,
  contactLists: {
    id: string;
  }[],
  events: {
    id: string;
    name: string | null;
    targetAudience: CampaignEventTargetAudience;
  }[],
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
      try {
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

        if (!listFromDb.contacts || listFromDb.contacts.length === 0) {
          logger.warn(`Contact list ${contactList.id} is empty`, {
            module: "marketing",
            action: "processCampaignInBackground",
            campaignId,
            organizerId,
          });
          continue;
        }

        for (const contact of listFromDb.contacts) {
          try {
            // Check if contact is unsubscribed
            const unsubscribes = await UnsubscribesService.getByContactId(contact.id);
            const isUnsubscribed = unsubscribes.some(
              (u) => u.campaignId === campaign.id || u.organizerId === organizerId,
            );
            if (isUnsubscribed) continue;

            if (campaign.type === CampaignType.EMAIL && contact.email) {
              const email = contact.email.toLowerCase().trim();
              if (email && !uniqueEmails.has(email)) {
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
              if (phone && !uniquePhones.has(phone)) {
                uniquePhones.add(phone);
                const smsTask = openPhone.sendTextMessage(phone, {
                  content: campaign.content,
                  inboxStatus: "done",
                });
                smsTasks.push(smsTask);
              }
            }
          } catch (contactError) {
            logger.error(
              `Failed to process contact ${contact.id} in contact list ${contactList.id}`,
              {
                module: "marketing",
                action: "processCampaignInBackground",
                error: contactError,
                campaignId,
                contactId: contact.id,
              },
            );
            // Continue with other contacts
          }
        }
      } catch (contactListError) {
        logger.error(`Failed to process contact list ${contactList.id}`, {
          module: "marketing",
          action: "processCampaignInBackground",
          error: contactListError,
          campaignId,
          contactListId: contactList.id,
        });
        // Continue with other contact lists
      }
    }

    // Process event customers (for both email and SMS campaigns)
    if (events && events.length > 0) {
      logger.info(
        `Processing ${events.length} events for ${campaign.type} campaign ${campaignId}`,
        {
          module: "marketing",
          action: "processCampaignInBackground",
          campaignId,
          eventCount: events.length,
          campaignType: campaign.type,
        },
      );

      for (const event of events) {
        try {
          // Check the target audience for this event
          const targetAudience = event.targetAudience;

          if (targetAudience === CampaignEventTargetAudience.ABANDONED_CARTS) {
            // Get only abandoned carts (PENDING status, no transactions) but exclude customers
            // who have already bought tickets for this event
            const abandonedCarts = await EventTicketCartService.getAbandonedCartsByEventId(
              event.id,
            );

            let abandonedCartEmailCount = 0;
            let abandonedCartSmsCount = 0;

            // Process abandoned carts only
            for (const cart of abandonedCarts) {
              if (campaign.type === CampaignType.EMAIL && cart.customer?.email) {
                const normalizedEmail = cart.customer.email.toLowerCase().trim();
                if (normalizedEmail && !uniqueEmails.has(normalizedEmail)) {
                  uniqueEmails.add(normalizedEmail);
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

              if (campaign.type === CampaignType.SMS && cart.customer?.phoneNumber) {
                const phone = cart.customer.phoneNumber.trim();
                if (phone && !uniquePhones.has(phone)) {
                  uniquePhones.add(phone);
                  abandonedCartSmsCount++;

                  // Add to SMS queue
                  const smsTask = openPhone.sendTextMessage(phone, {
                    content: campaign.content,
                    inboxStatus: "done",
                  });
                  smsTasks.push(smsTask);
                }
              }
            }

            logger.info(
              `Processed event ${event.id} for abandoned carts only in campaign ${campaignId}`,
              {
                module: "marketing",
                action: "processCampaignInBackground",
                campaignId,
                eventId: event.id,
                eventName: event.name,
                abandonedCarts: abandonedCarts.length,
                uniqueEmailsAdded: abandonedCartEmailCount,
                uniqueSmsAdded: abandonedCartSmsCount,
                targetAudience: "abandoned_carts",
                campaignType: campaign.type,
              },
            );
          } else {
            // Get only completed transactions (customers)
            const { transactions } = await EventTicketTransactionService.getByEventId(event.id, {
              withUsers: true,
              transactionStatusFilter: "completed_only",
            });

            let eventEmailCount = 0;
            let eventSmsCount = 0;

            for (const tx of transactions) {
              if (campaign.type === CampaignType.EMAIL) {
                const email = tx.customerEmail || tx.customer?.email;
                if (email) {
                  const normalizedEmail = email.toLowerCase().trim();
                  if (normalizedEmail && !uniqueEmails.has(normalizedEmail)) {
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

              if (campaign.type === CampaignType.SMS) {
                const phone = tx.customer?.phoneNumber;
                if (phone) {
                  const normalizedPhone = phone.trim();
                  if (normalizedPhone && !uniquePhones.has(normalizedPhone)) {
                    uniquePhones.add(normalizedPhone);
                    eventSmsCount++;

                    // Add to SMS queue
                    const smsTask = openPhone.sendTextMessage(normalizedPhone, {
                      content: campaign.content,
                      inboxStatus: "done",
                    });
                    smsTasks.push(smsTask);
                  }
                }
              }
            }

            logger.info(
              `Processed event ${event.id} for customers only in campaign ${campaignId}`,
              {
                module: "marketing",
                action: "processCampaignInBackground",
                campaignId,
                eventId: event.id,
                eventName: event.name,
                totalTransactions: transactions.length,
                uniqueEmailsAdded: eventEmailCount,
                uniqueSmsAdded: eventSmsCount,
                targetAudience: "customers",
                campaignType: campaign.type,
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
          // Continue with other events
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
      abandonedCartsEnabled: events.some(
        (e) => e.targetAudience === CampaignEventTargetAudience.ABANDONED_CARTS,
      ),
      targets: {
        contactLists: contactLists.length,
        events: events.length,
        eventTargets: events.map((e) => ({
          eventId: e.id,
          targetAudience: e.targetAudience,
        })),
      },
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

    // Update campaign stats after processing using atomic increment
    await CampaignService.incrementStat(campaign.id, "emailsSent", mailSentCount);
    await CampaignService.incrementStat(campaign.id, "smsSent", smsSentCount);

    // Update campaign status and sent time
    await CampaignService.update(campaign.id, {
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
        status: CampaignStatus.FAILED,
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

      // Validate campaign ownership
      if (campaign.organizerId !== organizerId) {
        throw new HTTPException(StatusCodes.HTTP_403_FORBIDDEN, {
          res: c.json({
            message: "You can only trigger campaigns that you own",
          }),
        });
      }

      // Validate campaign status
      if (campaign.status === CampaignStatus.SENT) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Campaign has already been sent",
          }),
        });
      }

      if (campaign.status === CampaignStatus.PROCESSING) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Campaign is currently being processed",
          }),
        });
      }

      if (campaign.status === CampaignStatus.FAILED) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Failed campaigns cannot be retriggered. Please create a new campaign.",
          }),
        });
      }

      // Validate campaign content
      if (!campaign.content || campaign.content.trim().length === 0) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Campaign content is required",
          }),
        });
      }

      if (
        campaign.type === CampaignType.EMAIL &&
        (!campaign.subject || campaign.subject.trim().length === 0)
      ) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Email campaigns require a subject line",
          }),
        });
      }

      // Validate that campaigns have at least one target (contact lists or events)
      const contactLists = campaign.contactLists || [];
      const events = campaign.events || [];

      if (contactLists.length === 0 && events.length === 0) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Campaign must have at least one contact list or event target",
          }),
        });
      }

      // Update campaign status to processing immediately
      await CampaignService.update(campaign.id, {
        status: CampaignStatus.PROCESSING,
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
