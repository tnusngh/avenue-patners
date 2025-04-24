import { Hono } from "hono";
import authRoutes from "@/modules/auth/auth.routes";
import organizerRouter from "@/modules/organizer/organizer.routes";
import userRouter from "@/modules/user/user.routes";

const v1Router = new Hono();

v1Router.route("/auth", authRoutes);
v1Router.route("/organizer", organizerRouter);
v1Router.route("/user", userRouter);

export default v1Router;
