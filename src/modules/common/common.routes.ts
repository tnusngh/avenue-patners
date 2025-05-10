import { Hono } from "hono";
import { getAllTimezonesHandler } from "./handlers/get-all-timezones.handler";

const commonRoutes = new Hono();

commonRoutes.get("/timezones", ...getAllTimezonesHandler);

export default commonRoutes;
