import { Hono } from "hono";
import { seedPermissions } from "@/db/seeds/permissions.seed";
import { RBACService } from "@/db/services/rbac.service";
import { db } from "@/db/connection";
import { permissionsTable } from "@/db/schema/common/permissions.db";

const testRoutes = new Hono();

/**
 * Test endpoint to seed permissions
 * GET /test/seed-permissions
 */
testRoutes.get("/seed-permissions", async (c) => {
  try {
    await seedPermissions(db);
    
    const permissionCount = await db.select().from(permissionsTable);
    
    return c.json({
      success: true,
      message: "Permissions seeded successfully",
      count: permissionCount.length,
      sample: permissionCount.slice(0, 5).map(p => ({ key: p.key, label: p.label }))
    });
  } catch (error) {
    return c.json({
      success: false,
      error: error instanceof Error ? error.message : "Unknown error"
    }, 500);
  }
});

/**
 * Test endpoint to check user permissions
 * GET /test/check-permissions?userId=xxx&organizerId=xxx&eventId=xxx
 */
testRoutes.get("/check-permissions", async (c) => {
  try {
    const userId = c.req.query("userId");
    const organizerId = c.req.query("organizerId");
    const eventId = c.req.query("eventId");
    
    if (!userId || !organizerId) {
      return c.json({
        success: false,
        error: "userId and organizerId are required"
      }, 400);
    }
    
    // Test different RBAC service methods
    const results = await Promise.all([
      RBACService.getUserEffectivePermissions({ userId, organizerId, eventId }),
      RBACService.getUserRoles({ userId, organizerId, eventId }),
      RBACService.isTeamMember({ userId, organizerId, eventId }),
      RBACService.userHasPermission({ 
        userId, 
        organizerId, 
        eventId, 
        permissionKey: "events.read" 
      }),
      RBACService.userHasAnyPermission({ 
        userId, 
        organizerId, 
        eventId, 
        permissionKeys: ["sales.read", "analytics.read"] 
      })
    ]);
    
    return c.json({
      success: true,
      userId,
      organizerId,
      eventId: eventId || null,
      results: {
        effectivePermissions: results[0],
        roles: results[1],
        isTeamMember: results[2],
        canReadEvents: results[3],
        hasFinancialAccess: results[4]
      }
    });
  } catch (error) {
    return c.json({
      success: false,
      error: error instanceof Error ? error.message : "Unknown error"
    }, 500);
  }
});

/**
 * Test protected endpoint
 * GET /test/protected-endpoint
 */
testRoutes.get("/protected-endpoint", (c) => {
  return c.json({
    message: "This is a protected endpoint",
    timestamp: new Date().toISOString(),
    note: "If you can see this, the route protection is working"
  });
});

export default testRoutes;
