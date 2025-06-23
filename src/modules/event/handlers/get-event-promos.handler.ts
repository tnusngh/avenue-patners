import factory from "@/lib/factory";
import {
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  getUserMiddleware,
} from "@/middlewares";
import { EventPromoService } from "@/db/services/event-promo.service";
import StatusCodes from "@/config/status-codes";

export const getEventPromosHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  async (c) => {
    const organizerId = c.var.user.id;
    const eventId = c.req.query("eventId");
    const promos = await EventPromoService.listPromos(organizerId, eventId);
    return c.json({ promos }, StatusCodes.HTTP_200_OK);
  },
);
