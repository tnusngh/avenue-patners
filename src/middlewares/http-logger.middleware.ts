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

  // Capture request body if it exists
  let requestBody = null;
  const contentType = req.header("content-type");

  if (req.method !== "GET" && req.method !== "HEAD" && contentType) {
    try {
      // Clone the request to read the body without consuming it
      const clonedRequest = req.raw.clone();

      if (contentType.includes("application/json")) {
        const text = await clonedRequest.text();
        if (text) {
          try {
            requestBody = JSON.parse(text);
          } catch {
            requestBody = text; // Keep as string if not valid JSON
          }
        }
      } else if (contentType.includes("application/x-www-form-urlencoded")) {
        const formData = await clonedRequest.formData();
        requestBody = Object.fromEntries(formData);
      } else if (contentType.includes("text/")) {
        requestBody = await clonedRequest.text();
      } else {
        requestBody = `[${contentType}]`; // Just indicate the content type for binary data
      }
    } catch (error) {
      requestBody = "[Error reading body]";
    }
  }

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

  // Capture response body (optional - be careful with large responses)
  let responseBody = null;
  const responseContentType = c.res.headers.get("content-type");

  if (responseContentType?.includes("application/json") && c.res.status >= 400) {
    // Only log response body for errors to avoid logging sensitive data
    try {
      const clonedResponse = c.res.clone();
      const text = await clonedResponse.text();
      if (text) {
        try {
          responseBody = JSON.parse(text);
        } catch {
          responseBody = text;
        }
      }
    } catch (error) {
      responseBody = "[Error reading response body]";
    }
  }

  // Sanitize sensitive data from request body

  // Log the request with all details
  logger.info("HTTP Request", {
    module: "http",
    action: "request",
    ...requestDetails,
    ...responseDetails,
    requestBody,
    responseBody,
    responseTime: `${responseTime}ms`,
  });
}
