import { Hono } from "hono";
import authRoutes from "@/modules/auth/auth.routes";
import organizerRouter from "@/modules/organizer/organizer.routes";
import userRouter from "@/modules/user/user.routes";
import eventRouter from "@/modules/event/event.routes";
import uploadRouter from "@/modules/upload/upload.routes";
import commonRoutes from "@/modules/common/common.routes";
import webhookRouter from "@/modules/webhook/webhook.routes";
import ticketRoutes from "@/modules/ticket/ticket.routes";
import paymentRoutes from "@/modules/payments/payment.routes";
import adminRoutes from "@/modules/admin/admin.routes";
import testRoutes from "@/modules/test/test.routes";
import { getUserMiddleware } from "@/middlewares/get-user.middleware";
import cartRoutes from "../../modules/cart/cart.routes";

const v1Router = new Hono();

// Apply getUserMiddleware globally to extract user info from JWT if present
v1Router.use("*", getUserMiddleware);

v1Router.route("/auth", authRoutes);
v1Router.route("/organizer", organizerRouter);
v1Router.route("/user", userRouter);
v1Router.route("/event", eventRouter);
v1Router.route("/upload", uploadRouter);
v1Router.route("/common", commonRoutes);
v1Router.route("/webhooks", webhookRouter);
v1Router.route("/ticket", ticketRoutes);
v1Router.route("/payment", paymentRoutes);
v1Router.route("/admin", adminRoutes);
v1Router.route("/cart", cartRoutes);

// Test routes (only in development)
if (process.env.NODE_ENV !== "production") {
  v1Router.route("/test", testRoutes);
}

export default v1Router;
