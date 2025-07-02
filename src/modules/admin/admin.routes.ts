import { Hono } from "hono";
import { postChangeUserRoleHandler } from "@/modules/admin/handlers/post-change-user-role.handler";
import { enforcePermissionMiddleware } from "@/middlewares/enforce-permission.middleware";

const adminRoutes = new Hono();

// All admin routes require super admin permissions
adminRoutes.post(
  "/change-user-role", 
  enforcePermissionMiddleware("system.admin", {
    getOrganizerId: () => "system", // System-level operation
  }),
  ...postChangeUserRoleHandler
);

export default adminRoutes;
