import { Hono } from "hono";
import { uploadFileHandler } from "./handlers/upload.handler";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";

const uploadRouter = new Hono();

// File uploads require basic authenticated access
uploadRouter.post("/:type", PermissionGuards.custom("uploads.create"), ...uploadFileHandler);

export default uploadRouter;
