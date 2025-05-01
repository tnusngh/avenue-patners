import morgan from "morgan";
import { stream } from "@/lib/logger";

function morganMiddleware(format: string) {
  const morganInstance = morgan(format, { stream });

  return async (c: any, next: () => Promise<void>) => {
    const req = c.req.raw;
    const res = c.res.raw;

    // Create a mock response object with necessary properties
    const mockRes = {
      ...res,
      _startAt: process.hrtime(),
      _startTime: new Date(),
      statusCode: 200, // Default status code
      getHeader: (name: string) => res.getHeader?.(name),
      setHeader: (name: string, value: string) => res.setHeader?.(name, value),
      getHeaders: () => res.getHeaders?.() || {},
      end: () => {}, // Mock end method
    };

    // Create a mock request object with necessary properties
    const mockReq = {
      ...req,
      _startAt: process.hrtime(),
      _startTime: new Date(),
      method: req.method,
      url: req.url,
      headers: req.headers || {},
      connection: {
        remoteAddress: req.socket?.remoteAddress || req.connection?.remoteAddress,
      },
    };

    // Log the request immediately
    morganInstance(mockReq, mockRes, () => {});

    // Continue with the request
    await next();
  };
}

export default morganMiddleware;
