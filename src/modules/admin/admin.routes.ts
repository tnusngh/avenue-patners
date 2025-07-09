import { Hono } from "hono";
import { postChangeUserRoleHandler } from "@/modules/admin/handlers/post-change-user-role.handler";

const adminRoutes = new Hono();

// All admin routes require super admin permissions
adminRoutes.post("/change-user-role", ...postChangeUserRoleHandler);

export default adminRoutes;
