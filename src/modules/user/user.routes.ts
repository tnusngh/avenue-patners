import { Hono } from "hono";
import { updateUserHandler } from "./handlers/update-user.handler";

const userRouter = new Hono();

userRouter.patch("/profile", ...updateUserHandler);

export default userRouter;
