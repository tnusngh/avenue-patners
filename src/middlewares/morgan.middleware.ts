import morgan from "morgan";
import { stream } from "@/lib/logger";
function morganMiddleware(format: string) {
  const morganInstance = morgan(format, { stream });
  return async (c: any, next: () => Promise<void>) => {
    const req = c.req.raw;
    const res = c.res.raw;
    morganInstance(req, res, () => {});
    await next();
  };
}

export default morganMiddleware;
