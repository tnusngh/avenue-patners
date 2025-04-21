import { Hono } from "hono";
import { register, login } from "./controller";

const authRouter = new Hono();

authRouter.post("/register", register);
authRouter.post("/login", login);

export default authRouter;
