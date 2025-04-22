import { Hono } from "hono";
import { loginHandler } from "./controller";

const authRouter = new Hono();

authRouter.post("/login", loginHandler);

export default authRouter;
