import { Hono } from "hono";
import { authMiddleware, validateRequest } from "@/middlewares";
import { updateUserSchema } from "./user.schema";
import { updateUserProfileHandler } from "./user.controller";

const userRouter = new Hono();

userRouter.patch(
  "/profile/",
  authMiddleware,
  validateRequest(updateUserSchema, "formData"),
  updateUserProfileHandler,
);

export default userRouter;
