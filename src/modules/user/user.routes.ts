import { Hono } from "hono";
import { authMiddleware, validateRequest } from "@/middlewares";
import { updateUserSchema } from "./user.schema";
import { updateUserProfileHandler, getUserDetailsHandler } from "./user.controller";

const userRouter = new Hono();

userRouter.patch(
  "/profile/",
  authMiddleware,
  validateRequest(updateUserSchema, "formData"),
  updateUserProfileHandler,
);

userRouter.get("/me", authMiddleware, getUserDetailsHandler);

export default userRouter;
