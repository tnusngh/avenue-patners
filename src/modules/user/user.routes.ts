import { Hono } from "hono";
import { updateUserHandler } from "./handlers/update-user.handler";
import { getMyTransactionsHandler } from "@/modules/user/handlers/get-my-transactions.handler";
import { deleteUserHandler } from "./handlers/delete-user.handler";

const userRouter = new Hono();

// User profile routes - will validate user ownership in handlers
userRouter.patch("/profile", ...updateUserHandler);
userRouter.get("/transactions", ...getMyTransactionsHandler);
userRouter.delete("/", ...deleteUserHandler);

export default userRouter;
