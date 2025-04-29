import { Hono } from "hono";
import { postRefreshTokenHandler } from "./handlers/post-refresh-token.handler";
import { postLoginHandler } from "./handlers/post-login.handler";
import { postVerifyOtpHandler } from "./handlers/post-verify-otp.handler";
import { getLoggedInUserHandler } from "./handlers/get-logged-in-user.handler";
const authRouter = new Hono();

authRouter.post("/login", ...postLoginHandler);
authRouter.post("/verify-otp", ...postVerifyOtpHandler);
authRouter.post("/refresh-token", ...postRefreshTokenHandler);
authRouter.get("/me", ...getLoggedInUserHandler);

export default authRouter;
