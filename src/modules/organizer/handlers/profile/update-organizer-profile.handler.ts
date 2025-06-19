import factory from "@/lib/factory";
import {
  customZValidator,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  getUserMiddleware,
} from "@/middlewares";
import { enforceSameOrganizer } from "@/middlewares/enforce-same-organizer.middleware";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { z } from "zod";
import { patchUpdateOrganizerProfileSchema } from "@/modules/organizer/organizer.schema";
import { OrganizerService } from "@/db/services/organizer.service";
import { OrganizerSocialsService } from "@/db/services/organizer-socials.service";

export const updateOrganizerProfileHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  customZValidator("param", z.object({ organizerId: z.string().uuid() })),
  enforceSameOrganizer("params", "organizerId"),
  customZValidator("json", patchUpdateOrganizerProfileSchema),
  async (c) => {
    const { organizerId } = c.req.valid("param");
    const { slug, email, name, phone, bio, profileImage, socials, coverImage, website } =
      c.req.valid("json");

    try {
      if (slug) {
        // check if slug already exists
        const existingOrgBySlug = await OrganizerService.getBySlug(slug);

        // If org with slug already exists, and they are different organizers, send an error
        if (existingOrgBySlug && existingOrgBySlug.id !== organizerId) {
          return c.json(
            {
              message: "Slug already taken",
            },
            StatusCodes.HTTP_409_CONFLICT,
          );
        }
      }

      // update socials
      if (socials && socials.length > 10) {
        return c.json(
          {
            message: "Organizer cannot have more than 10 socials.",
            error: {
              code: "ORGANIZER_SOCIALS_LIMIT_EXCEEDED",
              details: {
                currentCount: socials.length,
                maxAllowed: 10,
              },
            },
          },
          StatusCodes.HTTP_400_BAD_REQUEST,
        );
      }

      // Check for duplicate socials in the payload
      if (socials) {
        const seenIds = new Set<string | undefined>();
        for (const social of socials) {
          if (social.id && seenIds.has(social.id)) {
            return c.json(
              {
                message: "Duplicate social id in request.",
                error: {
                  code: "ORGANIZER_SOCIALS_DUPLICATE_ID_IN_PAYLOAD",
                  details: {
                    id: social.id,
                  },
                },
              },
              StatusCodes.HTTP_400_BAD_REQUEST,
            );
          }
          if (social.id) {
            seenIds.add(social.id);
          }
        }
      }
      const tasks: Promise<any>[] = [];

      // Count existing socials in DB for this organizer
      const existingSocials = await OrganizerSocialsService.getByOrganizerId(organizerId);
      const existingCount = existingSocials.length;
      const newSocialsCount = socials?.filter((s) => !s.id).length || 0;
      if (existingCount + newSocialsCount > 10) {
        return c.json(
          {
            message: `Organizer cannot have more than 10 socials, you can only add ${10 - existingCount} more.`,
            error: {
              code: "ORGANIZER_SOCIALS_LIMIT_EXCEEDED",
              details: {
                currentCount: existingCount + newSocialsCount,
                maxAllowed: 10,
              },
            },
          },
          StatusCodes.HTTP_400_BAD_REQUEST,
        );
      }

      socials?.forEach((social) => {
        // if id is provided in social, then update else create new
        if (social.id) {
          tasks.push(
            OrganizerSocialsService.updateById(social.id, {
              title: social.title,
              link: social.link,
            }),
          );
        } else {
          tasks.push(
            OrganizerSocialsService.create({
              organizerId,
              title: social.title,
              link: social.link,
            }),
          );
        }
      });

      await Promise.all(tasks);

      // Check if organizer exists before updating socials
      const updatedOrganizer = await OrganizerService.updateById(organizerId, {
        slug,
        name,
        profileImage,
        email,
        phone,
        bio,
        coverImage,
        website,
      });

      if (!updatedOrganizer) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: "Organizer not found",
          }),
        });
      }

      return c.json({
        message: "Organizer profile updated successfully",
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error updating organizer profile", {
        action: "handler:updateOrganizerProfileHandler",
        module: "organizer",
        organizerId,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal Server Error",
        }),
      });
    }
  },
);
