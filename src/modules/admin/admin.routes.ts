import { Hono } from "hono";
import { postChangeUserRoleHandler } from "@/modules/admin/handlers/post-change-user-role.handler";
import { postSeedPermissionsHandler } from "@/modules/admin/handlers/post-seed-permissions.handler";

const adminRoutes = new Hono();

// All admin routes require super admin permissions
adminRoutes.post("/change-user-role", ...postChangeUserRoleHandler);
adminRoutes.post("/seed-permissions", ...postSeedPermissionsHandler);

export default adminRoutes;
