import type { Context, Next } from "hono";
import logger from "@/lib/logger";

export async function httpLoggerMiddleware(c: Context, next: Next) {
  const start = Date.now();
  const req = c.req;

  // Extract request details
  const requestDetails = {
    method: req.method,
    path: new URL(req.url).pathname,
    query: Object.fromEntries(new URL(req.url).searchParams),
    ip: req.header("x-forwarded-for") || req.header("x-real-ip") || "unknown",
    userAgent: req.header("user-agent"),
    referer: req.header("referer"),
    protocol: new URL(req.url).protocol.replace(":", ""),
    host: req.header("host"),
  };

  // Wait for the response
  await next();

  // Calculate response time
  const responseTime = Date.now() - start;

  // Extract response details
  const responseDetails = {
    status: c.res.status,
    contentType: c.res.headers.get("content-type"),
    contentLength: c.res.headers.get("content-length"),
  };

  // Log the request with all details
  logger.info("HTTP Request", {
    module: "http",
    action: "request",
    ...requestDetails,
    ...responseDetails,
    responseTime: `${responseTime}ms`,
  });
}
