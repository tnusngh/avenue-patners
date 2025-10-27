import factory from "@/lib/factory";
import {
  createEventIdExtractor,
  PermissionGuards,
} from "@/middlewares/enforce-permission.middleware";
import { customZValidator } from "@/middlewares";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { UserService } from "@/db/services/user.service";
import { EventService } from "@/db/services/event.service";
import { EventTicketService } from "@/db/services/event-ticket.service";
import { EventTicketCartService } from "@/db/services/event-ticket-cart.service";
import { db } from "@/db/connection";
import { EventCounterService } from "@/db/services/event-counter.service";
import { EventTicketIntentService } from "@/db/services/event-ticket-intent.service";
import { EventTicketTransactionService } from "@/db/services/event-ticket-transaction.service";
import {
  CartStatus,
  TicketTransactionType,
  TransactionStatus,
  TicketTransactionPaymentMethod,
  type NewEventCheckinsItem,
  TicketTransactionCheckinStatus,
} from "@/db/schema";
import { OrganizerCustomersService } from "@/db/services/organizer-customers.service";
import { Mailer } from "@/lib/mailer";
import { generateTicketPurchaseSuccessTemplate } from "@/constants/mail-templates";
import { format } from "date-fns";
import { getCurrencySignFromCode } from "@/lib/helpers";
import { OrganizerService } from "@/db/services/organizer.service";
// import { compare } from "bcrypt";
import StripeService from "@/lib/stripe";
import { EventCheckinService } from "@/db/services/event-checkin.service";
import { EventCheckinItemService } from "@/db/services/event-checkin-item.service";
import { OrganizerMemberService } from "@/db/services/organizer-members.service";
import { io } from "@/index";
import { formatInTimeZone } from "date-fns-tz";
import { EventTicketTransactionsQrsService } from "../../../../db/services/event-ticket-transactions-qr.service";

export const postOrganizerEventWalkinTicketHandler = factory.createHandlers(
  PermissionGuards.events.tickets.walkin({
    getEventId: createEventIdExtractor("body"),
  }),
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid(),
    }),
  ),
  customZValidator(
    "json",
    z.object({
      eventId: z.string({ message: "Please enter event id" }).uuid("Please enter a valid event id"),
      tickets: z
        .object({
          ticketId: z
            .string({ message: "Please enter ticket id" })
            .uuid("Please enter a valid ticket id"),
          quantity: z.number({ message: "Please enter quantity" }).min(1, {
            message: "Quantity must be at least 1",
          }),
          // password: z.string().optional(),
          price: z.number().optional(),
        })
        .array()
        .min(1, "At least one ticket is required"),
      firstName: z.string({ message: "Please enter first name" }).trim(),
      lastName: z.string().trim().optional(),
      email: z.string().email().trim().optional(),
      phone: z.string().trim().optional(),
      paymentMethod: z.nativeEnum(TicketTransactionPaymentMethod, {
        message: "Valid payment methods are: comp, cash, card, tap_to_pay",
      }),
      autoCheckin: z.boolean().optional(),
      timezone: z.string().optional(),
    }),
  ),
  async (c) => {
    const { organizerId } = c.req.valid("param");
    const {
      firstName,
      phone,
      eventId,
      tickets,
      lastName,
      email,
      paymentMethod,
      autoCheckin,
      timezone,
    } = c.req.valid("json");

    try {
      // Get or create customer (phone is optional for comp tickets)
      let customer = null;
      if (phone) {
        customer = await UserService.getByPhoneNumber(phone);
        if (!customer) {
          // Create customer if not found for any payment method
          customer = (await UserService.create(phone, {}))[0];
        }
      }

      const event = await EventService.getById(eventId);
      if (!event || event.deletedAt) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: "Event not found" }),
        });
      }
      if (!event.isActive) {
        throw new HTTPException(StatusCodes.HTTP_403_FORBIDDEN, {
          res: c.json({ message: "Event is not active" }),
        });
      }
      // if (new Date() > event.endDate) {
      //   throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
      //     res: c.json({ message: "You can't book ticket after it's over" }),
      //   });
      // }

      const organizer = await OrganizerService.getById(event.organizerId);
      if (!organizer) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: "Organizer not found" }),
        });
      }

      // For card and tap to pay payments, check if organizer is stripe onboarded
      if (
        paymentMethod === TicketTransactionPaymentMethod.CARD ||
        paymentMethod === TicketTransactionPaymentMethod.TAP_TO_PAY
      ) {
        if (!organizer.stripeAccountId || !organizer.isStripeOnboarded) {
          throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
            res: c.json({
              message: "Organizer is not onboarded on stripe for card and tap to pay payments",
            }),
          });
        }
      }

      // Validate all tickets and resolve price
      const ticketDetails = await Promise.all(
        tickets.map(async (ticketItem) => {
          const ticket = await EventTicketService.getById(ticketItem.ticketId, {
            eventId: event.id,
          });
          if (!ticket || !ticket.isActive) {
            throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
              res: c.json({ message: `Ticket with id ${ticketItem.ticketId} not found` }),
            });
          }
          const currentQuantity = (ticket.quantity || 0) - (ticket.soldQuantity || 0);
          if (currentQuantity < ticketItem.quantity) {
            throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
              res: c.json({
                message: `Requested amount of tickets are not available for ${ticket.name}`,
                errors: { quantity: "Requested amount of tickets are not available" },
              }),
            });
          }
          if (
            (ticket.minPurchasePower && ticketItem.quantity < ticket.minPurchasePower) ||
            (ticket.maxPurchasePower && ticketItem.quantity > ticket.maxPurchasePower)
          ) {
            throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
              res: c.json({
                message: `Invalid quantity for ${ticket.name}`,
                errors: {
                  quantity: `Quantity must be between ${ticket.minPurchasePower} and ${ticket.maxPurchasePower}`,
                },
              }),
            });
          }
          // if (ticket.password) {
          //   if (!ticketItem.password) {
          //     throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          //       res: c.json({
          //         message: `Password is required for ${ticket.name}`,
          //         errors: { password: "Password is required" },
          //       }),
          //     });
          //   }
          //   const isPasswordValid = await compare(
          //     String(ticketItem.password),
          //     String(ticket.password),
          //   );
          //   if (!isPasswordValid) {
          //     throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          //       res: c.json({
          //         message: `Invalid password for ${ticket.name}`,
          //         errors: { password: "Invalid password" },
          //       }),
          //     });
          //   }
          // }

          // For comp tickets, price is always 0
          // For other payment methods, use provided price or fallback to ticket price
          const resolvedPrice =
            paymentMethod === TicketTransactionPaymentMethod.COMP
              ? 0
              : typeof ticketItem.price === "number"
                ? ticketItem.price
                : ticket.price;

          return {
            ticket,
            quantity: ticketItem.quantity,
            price: resolvedPrice,
          };
        }),
      );

      // Calculate total amount
      const totalAmount = ticketDetails.reduce((acc, t) => acc + (t.price || 0) * t.quantity, 0);

      // For card and tap to pay payments, create Stripe payment intent
      if (
        paymentMethod === TicketTransactionPaymentMethod.CARD ||
        paymentMethod === TicketTransactionPaymentMethod.TAP_TO_PAY
      ) {
        const stripeService = new StripeService();

        // Create or get customer for Stripe
        let stripeCustomerId = customer?.stripeCustomerId;
        if (!stripeCustomerId && customer) {
          const newStripeCustomer = await stripeService.createCustomerId(customer.id, {
            email: customer.email || email || "",
            name: `${customer.firstName || firstName} ${customer.lastName || lastName || ""}`,
            phoneNumber: customer.phoneNumber,
          });
          if (newStripeCustomer) {
            stripeCustomerId = newStripeCustomer;
            await UserService.update(customer.id, {
              stripeCustomerId: newStripeCustomer,
            });
          }
        }

        // Build description for Stripe
        const ticketDescription = ticketDetails
          .map(({ ticket, quantity }) => `${ticket.name} X ${quantity}`)
          .join(", ");
        const description = `${ticketDescription} for event ${event.name}`;

        // Calculate application fees for walkin card and tap to pay payments

        // Calculate paid tickets count (only count tickets that have a price > 0)
        const paidTicketsCount = ticketDetails.reduce((acc, t) => {
          return acc + ((t.price || 0) > 0 ? t.quantity : 0);
        }, 0);

        // Check if there are any originally paid tickets (for platform fee calculation)
        const hasPaidTickets = paidTicketsCount > 0;

        let platformFee = 0;
        let transactionFee = 0;

        if (hasPaidTickets) {
          // Platform fee percentage should be calculated on the total amount (no discount in walk-in)
          const platformFeePercentage = Math.floor(
            totalAmount * (organizer.platformFeePercentage / 100),
          );
          transactionFee = organizer.platformFeePerTicket * paidTicketsCount;
          platformFee = platformFeePercentage + transactionFee;
        } else {
          // No platform fees for free tickets only
          platformFee = 0;
          transactionFee = 0;
        }

        const totalPrice = Math.floor(totalAmount + platformFee);
        const applicationFeesAmount = Math.floor(platformFee);

        // Create a cart for the walkin card or tap to pay payment
        const cart = await EventTicketCartService.create({
          customerId: customer?.id || null,
          eventId: event.id,
          organizerId: event.organizerId,
          totalAmount: totalAmount, // Use base amount without platform fees
          status: CartStatus.PURCHASED,
          currency: organizer.currency ?? "usd",
          tickets: ticketDetails.map(({ ticket, quantity, price }) => ({
            ticketId: ticket.id,
            quantity,
            price: price || 0,
            name: ticket.name || "",
          })),
        });

        // Create Stripe payment intent first
        const paymentIntent = await stripeService.createConnectedAccountPaymentIntent({
          amount: totalPrice,
          currency: organizer.currency ?? "usd",
          applicationFeesAmount: applicationFeesAmount,
          connectedAccountId: organizer.stripeAccountId,
          customerAccountId: stripeCustomerId || undefined,
          email: email || customer?.email || undefined,
          paymentMethodTypes:
            paymentMethod === TicketTransactionPaymentMethod.TAP_TO_PAY
              ? ["card_present"]
              : ["card"],
          description,
          meta: {
            customerName: `${firstName} ${lastName || ""}`,
            customerEmail: email || customer?.email || "",
            customerPhoneNumber: (customer?.phoneNumber || phone || "").toString(),
            eventName: event.name || "",
            customerId: customer?.id || "",
            eventId: event.id,
            eventSlug: event.slug,
            organizerId: event.organizerId,
            paymentMethod:
              paymentMethod === TicketTransactionPaymentMethod.TAP_TO_PAY
                ? "walkin_tap_to_pay"
                : "walkin_card",
            manualSellSoldBy: c.var.user?.id || "",
            autoCheckin: String(autoCheckin),
          },
        });

        // Create intent in database with the Stripe intent ID
        const createdIntent = await EventTicketIntentService.create({
          customerId: customer?.id || null,
          eventId: event.id,
          organizerId: event.organizerId,
          stripeIntentId: paymentIntent.id,
          totalAmount: totalPrice,
          currency: organizer.currency ?? "usd",
          stripeCustomerId: customer?.stripeCustomerId ?? null,
          cartId: cart.id,
          customerFirstName: firstName,
          customerLastName: lastName ?? null,
          customerEmail: email ?? null,
          timezone,
        });

        return c.json(
          {
            message: "Payment intent created successfully",
            payload: {
              clientSecret: paymentIntent.client_secret,
              paymentIntentId: paymentIntent.id,
              intentId: createdIntent.id,
              eventId: event.id,
              organizerId: event.organizerId,
            },
          },
          StatusCodes.HTTP_201_CREATED,
        );
      }

      // For comp and cash payments, create transaction immediately
      const { paymentIntent } = await db.transaction(async (tx) => {
        let organizerCustomer = null;
        if (customer) {
          organizerCustomer = await OrganizerCustomersService.getByCustomerAndOrganizerId(
            customer.id,
            event.organizerId,
          );
          if (!organizerCustomer) {
            organizerCustomer = await OrganizerCustomersService.create(
              {
                organizerId: event.organizerId,
                customerId: customer.id,
                ticketsBought: 0,
                totalTicketAmountSpent: 0,
              },
              {
                tx,
              },
            );
          }
        }

        // For comp and cash payments, there are no platform fees
        const platformFee = 0;
        const totalPrice = totalAmount;

        // Create a cart
        const cart = await EventTicketCartService.create(
          {
            customerId: customer?.id || null,
            eventId: event.id,
            organizerId: event.organizerId,
            totalAmount: totalAmount, // Use base amount without platform fees
            status: CartStatus.PURCHASED,
            currency: organizer.currency || "usd",
            tickets: ticketDetails.map(({ ticket, quantity, price }) => ({
              ticketId: ticket.id,
              quantity,
              price: price || 0,
              name: ticket.name || "",
            })),
          },
          { tx },
        );

        // Create payment intent
        const paymentIntent = await EventTicketIntentService.create(
          {
            customerId: customer?.id || null,
            eventId: event.id,
            organizerId: event.organizerId,
            totalAmount: totalPrice,
            currency: organizer.currency || "usd",
            stripeCustomerId: customer?.stripeCustomerId ?? null,
            cartId: cart.id,
            customerFirstName: firstName,
            customerLastName: lastName ?? null,
            customerEmail: email ?? null,
            succeededAt: new Date(),
            timezone,
          },
          { tx },
        );

        const saleReference = await EventCounterService.generateSaleReference(
          paymentIntent.eventId,
        );

        const dbPaymentMethod =
          paymentMethod === TicketTransactionPaymentMethod.COMP
            ? TicketTransactionPaymentMethod.COMP // Use CASH for comp
            : paymentMethod === TicketTransactionPaymentMethod.CASH
              ? TicketTransactionPaymentMethod.CASH
              : paymentMethod === TicketTransactionPaymentMethod.TAP_TO_PAY
                ? TicketTransactionPaymentMethod.TAP_TO_PAY
                : TicketTransactionPaymentMethod.CARD;

        const newTransaction = await EventTicketTransactionService.create(
          {
            saleReference,
            currency: paymentIntent.currency,
            transactionType: TicketTransactionType.MANUAL_SELL,
            paymentMethod: dbPaymentMethod,
            manualSellSoldBy: c.var.user?.id ?? null,
            customerId: paymentIntent.customerId,
            eventId: paymentIntent.eventId,
            intentId: paymentIntent.id,
            organizerId: paymentIntent.organizerId,
            platformFee: platformFee,
            organizerShare: totalAmount,
            organizerShareWithoutPromo: totalAmount,
            status: TransactionStatus.COMPLETED,
            cartId: cart.id,
            transactionAmount: totalPrice,
            stripeFee: 0,
            receiptUrl: null,
            netTransactionAmount: totalPrice,
            customerFirstName: paymentIntent.customerFirstName,
            customerLastName: paymentIntent.customerLastName,
            customerEmail: paymentIntent.customerEmail ?? "",
          },
          { tx },
        );

        const checkinItems: Omit<NewEventCheckinsItem, "checkinId">[] = [];

        // Update ticket quantities
        await Promise.all(
          tickets.map(async (ticket) => {
            const ticketDetails = await EventTicketService.getById(ticket.ticketId);
            if (!ticketDetails) return;
            await EventTicketService.updateById(
              ticket.ticketId,
              {
                soldQuantity: (ticketDetails.soldQuantity || 0) + ticket.quantity,
                updatedAt: new Date(),
              },
              { tx },
            );

            if (autoCheckin) {
              const cartTicketItem = cart?.tickets.find(
                (item) => ticketDetails.id === item.ticketId,
              );

              if (cartTicketItem && cartTicketItem?.id) {
                checkinItems.push({
                  cartItemId: cartTicketItem?.id,
                  checkinQuantity: ticket.quantity,
                  ticketId: ticketDetails.id,
                });
              }
            }
          }),
        );

        const totalTickets = tickets.reduce((acc, ticket) => acc + ticket.quantity, 0);

        // Update organizer customer stats
        if (organizerCustomer && organizerCustomer.customerId) {
          await OrganizerCustomersService.update(
            organizerCustomer.customerId,
            event.organizerId,
            {
              ticketsBought: organizerCustomer.ticketsBought + totalTickets,
              lastBoughtAt: new Date(),
              totalTicketAmountSpent: (organizerCustomer.totalTicketAmountSpent ?? 0) + totalPrice,
            },
            { tx },
          );
        }

        // Update organizer stats using atomic increment
        await OrganizerService.incrementStat(organizer.id, "totalRevenueAmount", totalAmount, {
          tx,
        });
        await OrganizerService.incrementStat(organizer.id, "totalSaleAmount", totalPrice, { tx });
        await OrganizerService.incrementStat(organizer.id, "totalTicketsSold", totalTickets, {
          tx,
        });

        // Update event stats using atomic increment
        await EventService.incrementStat(event.id, "totalOrganizerEarnings", totalAmount, { tx });
        await EventService.incrementStat(event.id, "totalPlatformEarnings", platformFee, { tx });
        await EventService.incrementStat(event.id, "totalTicketsSold", totalTickets, { tx });

        // auto checkin if enabled
        if (autoCheckin) {
          const checkin = await EventCheckinService.create(
            {
              eventId: newTransaction.eventId,
              transactionId: newTransaction.id,
              customerId: newTransaction.customerId,
              checkedInBy: c.var.user.id,
              checkinQuantity: totalTickets,
            },
            {
              tx,
            },
          );

          const transformedCheckinItems = checkinItems.map((item) => ({
            ...item,
            checkinId: checkin.id,
          }));

          await EventCheckinItemService.create(transformedCheckinItems, { tx });

          await EventTicketTransactionService.update(
            newTransaction.id,
            {
              checkinStatus: TicketTransactionCheckinStatus.COMPLETE,
              checkinQuantity: totalTickets,
            },
            {
              tx,
            },
          );

          // Update event checkin stats using atomic increment
          await EventService.incrementStat(event.id, "totalCheckedIn", totalTickets, {
            tx,
          });

          // Emit socket event to organizer and all team members
          try {
            const teamUserIds = await OrganizerMemberService.getUserIdsByOrganizerId(organizerId);
            io.to(`organizer:${organizerId}`).emit("checkin:updated", {
              organizerId,
              eventId: newTransaction.eventId,
              transactionId: newTransaction.id,
              actionBy: c.var.user.id,
              quantity: totalTickets,
              tickets,
              action: "checked_in",
            });

            logger.info("Emitting checkin updated event to organizer", {
              module: "sockets",
              action: "emit:checkin:updated",
              organizerId,
              eventId: newTransaction.eventId,
              transactionId: newTransaction.id,
            });

            for (const userId of teamUserIds) {
              io.to(`user:${userId}`).emit("checkin:updated", {
                organizerId,
                eventId: newTransaction.eventId,
                transactionId: newTransaction.id,
                actionBy: c.var.user.id,
                quantity: totalTickets,
                tickets,
                action: "checked_in",
              });

              logger.info("Emitting checkin updated event to team member", {
                module: "sockets",
                action: "emit:checkin:updated",
                organizerId,
                eventId: newTransaction.eventId,
                transactionId: newTransaction.id,
              });
            }
          } catch (emitErr) {
            logger.error("Failed to emit checkin event via socket", {
              module: "sockets",
              action: "emit:checkin:updated",
              error: emitErr,
              organizerId,
            });
          }
        }

        // Create QR records for the transaction - create one QR record per individual ticket
        const qrRecords = [];
        let qrIndex = 1;
        for (const ticket of cart.tickets) {
          for (let i = 0; i < ticket.quantity; i++) {
            qrRecords.push({
              transactionId: newTransaction.id,
              ticketId: ticket.ticketId,
              cartItemId: ticket.id,
              ticketQuantity: 1,
              isCheckedIn: autoCheckin,
              isAllowedToCheckin: true,
              checkedInBy: autoCheckin ? (c.var.user?.id ?? null) : null,
              index: qrIndex,
            });
            qrIndex++;
          }
        }

        const qrs = await EventTicketTransactionsQrsService.create(qrRecords, { tx });

        // Create clean ticket data to avoid circular references
        const cleanTickets = cart.tickets.map((ticket) => ({
          name: ticket.name,
          quantity: ticket.quantity,
          price: ticket.price / 100,
        }));

        const cleanQrTickets = cart.tickets.map((ticket) => {
          // Find all QR records for this cart item
          const qrRecords = qrs.filter((qr) => qr.cartItemId === ticket.id);
          return {
            id: ticket.ticketId,
            name: ticket.name,
            quantity: ticket.quantity,
            qrId: qrRecords[0]?.id, // Use the first QR ID for backward compatibility
            qrIndex: qrRecords[0]?.index,
          };
        });

        const emailTemplate = await generateTicketPurchaseSuccessTemplate({
          transactionNumber: newTransaction.transactionNumber?.toString() ?? "",
          saleReference: newTransaction.saleReference || "",
          date: timezone
            ? formatInTimeZone(newTransaction.createdAt, timezone, "MM/dd/yyyy")
            : format(newTransaction.createdAt, "MM/dd/yyyy"),
          customerFirstName: newTransaction.customerFirstName,
          customerLastName: newTransaction.customerLastName ?? "",
          event: {
            name: event.name || "",
            flyer: event.flyer || "",
            startDate: event?.startDate
              ? formatInTimeZone(event.startDate, event.timezone || "UTC", "MM/dd/yyyy")
              : "",
            endDate: event?.endDate
              ? formatInTimeZone(event.endDate, event.timezone || "UTC", "MM/dd/yyyy")
              : "",
            startTime: event?.startDate
              ? formatInTimeZone(event.startDate, event.timezone || "UTC", "hh:mm a")
              : "",
            endTime: event?.endDate
              ? formatInTimeZone(event.endDate, event.timezone || "UTC", "hh:mm a")
              : "",
            venue: event.venueName ?? "TBA",
          },
          tickets: cleanTickets,
          totalQty: tickets.reduce((acc, ticket) => acc + ticket.quantity, 0),
          platformFee: `${getCurrencySignFromCode(newTransaction.currency)}${platformFee / 100}`,
          totalPrice: `${getCurrencySignFromCode(newTransaction.currency)}${totalPrice / 100}`,
          organizer: {
            // phone: organizer.phone || undefined,
            email: organizer.email || undefined,
          },
          qrData: {
            transactionId: newTransaction.id,
            organizerId: newTransaction.organizerId,
            eventId: newTransaction.eventId,
            eventSlug: event.slug,
            customerId: newTransaction.customerId || "",
            customerEmail: newTransaction.customerEmail || "",
            customerFirstName: newTransaction.customerFirstName,
            customerLastName: newTransaction.customerLastName || undefined,
            tickets: cleanQrTickets,
            totalTickets: totalTickets,
          },
          individualTicketQRs: (() => {
            // Generate individual ticket QR codes with proper QR ID mapping
            const individualTicketQRs = [];
            let ticketCounter = 1;

            for (const ticket of cart.tickets) {
              const qrRecords = qrs.filter((qr) => qr.cartItemId === ticket.id);
              for (let i = 0; i < ticket.quantity; i++) {
                const qrRecord = qrRecords[i];
                if (qrRecord) {
                  individualTicketQRs.push({
                    ticketId: ticket.ticketId,
                    ticketName: ticket.name,
                    ticketIndex: ticketCounter,
                    qrId: qrRecord.id,
                    qrData: {
                      transactionId: newTransaction.id,
                      organizerId: newTransaction.organizerId,
                      eventId: newTransaction.eventId,
                      eventSlug: event.slug,
                      customerId: newTransaction.customerId || "",
                      customerEmail: newTransaction.customerEmail || "",
                      customerFirstName: newTransaction.customerFirstName,
                      customerLastName: newTransaction.customerLastName || undefined,
                      ticketId: ticket.ticketId,
                      ticketName: ticket.name,
                      ticketIndex: ticketCounter,
                      totalTicketsInTransaction: totalTickets,
                      qrId: qrRecord.id,
                      qrIndex: qrRecord.index,
                    },
                  });
                  ticketCounter++;
                }
              }
            }

            return individualTicketQRs;
          })(),
        });

        const mailer = new Mailer();

        if (paymentIntent.customerEmail) {
          void mailer.sendMail({
            to: paymentIntent.customerEmail ?? "",
            subject: `Your Tickets for ${event.name} - Order #${newTransaction.transactionNumber?.toString() ?? ""}`,
            html: emailTemplate.html,
            attachments: emailTemplate.attachments,
            replyTo: organizer.email || undefined,
          });
        }

        if (organizer.email) {
          void mailer.sendMail({
            to: organizer.email,
            subject: `[Partner Copy] Your Tickets for ${event.name} - Order #${newTransaction.transactionNumber?.toString() ?? ""}`,
            html: emailTemplate.html,
            attachments: emailTemplate.attachments,
            replyTo: organizer.email || undefined,
          });
        }

        return { paymentIntent };
      });

      const successMessage =
        paymentMethod === TicketTransactionPaymentMethod.COMP
          ? "Comp tickets issued successfully"
          : paymentMethod === TicketTransactionPaymentMethod.CASH
            ? "Cash tickets sold successfully"
            : "Tickets processed successfully";

      return c.json(
        {
          message: successMessage,
          payload: {
            intentId: paymentIntent.id,
            eventId: event.id,
            organizerId: event.organizerId,
          },
        },
        StatusCodes.HTTP_201_CREATED,
      );
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error creating walkin ticket", {
        module: "organizer",
        action: "handler:postOrganizerEventWalkinTicket",
        userId: c.var.user?.id,
        paymentMethod,
        error: err,
      });
      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
