import { Hono } from "hono";
import authRoutes from "@/modules/auth/auth.routes";
import organizerRouter from "@/modules/organizer/organizer.routes";

const v1Router = new Hono();

v1Router.route("/auth", authRoutes);
v1Router.route("/organizer", organizerRouter);

export default v1Router;
