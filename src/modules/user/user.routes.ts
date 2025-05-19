import { Hono } from "hono";
import { updateUserHandler } from "./handlers/update-user.handler";
import { getMyTransactionsHandler } from "@/modules/user/handlers/get-my-transactions.handler";

const userRouter = new Hono();

userRouter.patch("/profile", ...updateUserHandler);
userRouter.get("/transactions", ...getMyTransactionsHandler);

export default userRouter;
