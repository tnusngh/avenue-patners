import factory from "@/lib/factory";
import { customZValidator, enforceAuthMiddleware, getUserMiddleware } from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { postEventTicketVerifyPasswordSchema } from "@/modules/ticket/ticket.schema";
import { EventTicketService } from "@/db/services/event-ticket.service";
import { compare } from "bcrypt";

export const postEventTicketVerifyPasswordHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  customZValidator("json", postEventTicketVerifyPasswordSchema),
  async (c) => {
    try {
      const { password, ticketId } = c.req.valid("json");

      const ticket = await EventTicketService.getById(ticketId);

      if (!ticket) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: "Ticket not found",
          }),
        });
      }

      const isPasswordValid = ticket.password && (await compare(password, ticket.password));

      if (!isPasswordValid) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Invalid password",
          }),
        });
      }

      return c.json({
        message: "Password is valid",
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error verifying ticket password", {
        module: "ticket",
        action: "handler:postEventTicketVerifyPasswordHandler",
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
