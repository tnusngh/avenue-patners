import { Hono } from "hono";
import { getAllTimezonesHandler } from "./handlers/timezones/get-all-timezones.handler";
import { postCountryHandler } from "./handlers/countries/post-country.handler";

const commonRoutes = new Hono();

commonRoutes.get("/timezones", ...getAllTimezonesHandler);
commonRoutes.post("/countries", ...postCountryHandler);

export default commonRoutes;
