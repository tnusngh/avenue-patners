import factory from "@/lib/factory";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";

export const postOrganizerEventWalkinTicketHandler = factory.createHandlers(
  PermissionGuards.events.tickets.walkin({
    eventId: (c: any) => c.params.eventId,
  }),
);
