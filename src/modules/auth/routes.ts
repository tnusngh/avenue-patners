import { Hono } from "hono";
import { postLoginSchema } from "./schema";
import { postLoginHandler } from "./controller";
import { validateRequest } from "@/middleware/validate-request";

const authRouter = new Hono();

authRouter.post("/login", validateRequest(postLoginSchema), postLoginHandler);

export default authRouter;
