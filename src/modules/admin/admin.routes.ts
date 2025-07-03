import { Hono } from "hono";
import { postChangeUserRoleHandler } from "@/modules/admin/handlers/post-change-user-role.handler";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";

const adminRoutes = new Hono();

// All admin routes require super admin permissions
adminRoutes.post(
  "/change-user-role",
  PermissionGuards.admin.system(),
  ...postChangeUserRoleHandler,
);

export default adminRoutes;
