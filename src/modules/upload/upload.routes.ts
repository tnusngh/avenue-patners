import { Hono } from "hono";
import { postUploadFileHandler } from "./upload.controller";
import { authMiddleware } from "@/middlewares";

const uploadRouter = new Hono();

uploadRouter.post("/", authMiddleware, postUploadFileHandler);

export default uploadRouter;
