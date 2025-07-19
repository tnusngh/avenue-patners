import { Hono } from "hono";
import { uploadFileHandler } from "./handlers/upload.handler";

const uploadRouter = new Hono();

// File uploads require upload permission
uploadRouter.post("/:type", ...uploadFileHandler);

export default uploadRouter;
