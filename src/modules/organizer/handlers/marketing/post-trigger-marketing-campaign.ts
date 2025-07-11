import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { CampaignService } from "@/db/services/campaign.service";
import { ContactListsService } from "@/db/services/contact-lists.service";
import { Mailer } from "@/lib/mailer";
import { CampaignStatus, CampaignType } from "@/db/schema";
import OpenPhone from "@/lib/open-phone";
import { env } from "@/config/env";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";
import { UnsubscribesService } from "@/db/services/unsubscribes.service";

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

      if (campaign.status === CampaignStatus.SENT) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Campaign has already been sent",
          }),
        });
      }

      // get contact list for the organizer
      const contactLists = campaign.contactLists;
      if (!contactLists || contactLists.length === 0) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "No contact lists associated with this campaign",
          }),
        });
      }

      const tasks: Promise<any>[] = [];
      const mailer = new Mailer();
      const openPhone = new OpenPhone(env.OPENPHONE_FROM_NUMBER, env.OPENPHONE_USER_ID);
      let mailSentCount = 0;
      let smsSentCount = 0;

      // Trigger mail/sms for each contact list
      for (const contactList of contactLists) {
        const listFromDb = await ContactListsService.getById(contactList.id, {
          withContacts: true,
        });

        if (!listFromDb) {
          throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
            res: c.json({
              message: `No contacts found in contact list ${contactList.id}`,
            }),
          });
        }

        for (const contact of listFromDb.contacts) {
          // Check if contact is unsubscribed for this campaign
          const unsubscribes = await UnsubscribesService.getByContactId(contact.id);
          const isUnsubscribed = unsubscribes.some(
            (u) => u.campaignId === campaign.id || u.organizerId === organizerId,
          );
          if (isUnsubscribed) continue;

          if (campaign.type === CampaignType.EMAIL && contact.email) {
            mailer.sendMail({
              to: contact.email,
              subject: campaign.subject,
              html: campaign.content,
            });
            mailSentCount++;
          }

          if (campaign.type === CampaignType.SMS && contact.phone) {
            tasks.push(
              openPhone.sendTextMessage(contact.phone, {
                content: campaign.content,
                inboxStatus: "done",
              }),
            );
            smsSentCount++;
          }
        }

        await Promise.allSettled(tasks);
      }

      await CampaignService.update(campaign.id, {
        stats: {
          emailsSent: campaign.stats?.emailsSent || 0 + mailSentCount,
          smsSent: campaign.stats?.smsSent || 0 + smsSentCount,
        },
        status: CampaignStatus.SENT,
        updatedAt: new Date(),
      });

      return c.json({
        message: "Campaign triggered successfully",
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
