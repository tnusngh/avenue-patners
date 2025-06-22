import logger from "@/lib/logger";
import { and, eq } from "drizzle-orm";
import { eventTicketCartItemsTable } from "@/db/schema";

export namespace EventTicketCartItemService {
  /**
   * Get a cart item using cart id and ticket id
   * @param cartId unique id of cart
   * @param ticketId unique id of ticket
   */
  export async function getByCartIdAndTicketId(cartId: string, ticketId: string) {
    try {
      return await db.query.eventTicketCartItemsTable.findFirst({
        where: and(
          eq(
            eventTicketCartItemsTable.cartId,
            cartId,
            eventTicketCartItemsTable.ticketId,
            ticketId,
          ),
        ),
      });
    } catch (err) {
      logger.error("Error getting event ticket cart item", {
        module: "event",
        action: "service:eventTicketCartItemService:getByCartIdAndTicketId",
        error: err,
      });

      throw err;
    }
  }
}
