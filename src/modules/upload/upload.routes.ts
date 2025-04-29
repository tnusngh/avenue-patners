import { Hono } from "hono";
import { uploadFileHandler } from "./handlers/upload.handler";

const uploadRouter = new Hono();

uploadRouter.post("/:type", ...uploadFileHandler);

export default uploadRouter;
