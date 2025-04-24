import type { Context } from "hono";
import logger from "@/lib/logger";
import { db } from "@/db/connection";

export async function postOnboardingHandler(c: Context) {
  try {
    const userId = c.get("userId");

    return c.json(
      {
        message: "Working",
        payload: userId,
      },
      200,
    );

    // const account = await stripe.accounts.create({
    //         type: "express",
    //         capabilities: {
    //             card_payments: {
    //                 requested: true
    //             },
    //             transfers: {
    //                 requested: true
    //             },
    //         },
    //     });

    //     const organizer = new Organizer({
    //         name: req.body.name,
    //         stripeAccountId: account.id,
    //         user_id: req.body.userId,
    //     });
    //     await organizer.save();
    //     const accountLink = await stripe.accountLinks.create({
    //         account: account.id,
    //         refresh_url: `${url}/stripe-return`,
    //         return_url: `${url}/stripe-success/${account.id}`,
    //         type: "account_onboarding",
    //     });
    //     res.json({
    //         success: true,
    //         accountLink: accountLink.url,
    //         organizerId: organizer._id,
    //     });
  } catch (err) {
    logger.error("Error creating connected account: ", err);
    return c.json({ message: "Internal server error" }, 500);
  }
}
