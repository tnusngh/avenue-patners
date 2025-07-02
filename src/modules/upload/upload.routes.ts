import { Hono } from "hono";
import { uploadFileHandler } from "./handlers/upload.handler";
import { enforcePermissionMiddleware } from "@/middlewares/enforce-permission.middleware";

const uploadRouter = new Hono();

// File uploads require basic authenticated access
uploadRouter.post(
  "/:type", 
  enforcePermissionMiddleware("uploads.create", {
    getOrganizerId: (c) => c.req.query("organizerId") || "system",
  }),
  ...uploadFileHandler
);

export default uploadRouter;
