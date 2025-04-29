import { Hono } from "hono";
import { uploadFileHandler } from "./handlers/upload.handler";

const uploadRouter = new Hono();

uploadRouter.post("/", ...uploadFileHandler);

export default uploadRouter;
