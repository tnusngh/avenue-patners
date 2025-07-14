import { Hono } from "hono";
import { postCartHandler } from "./handlers/post-cart.handler";

const cartRoutes = new Hono();

cartRoutes.post("/", ...postCartHandler);

export default cartRoutes;
