import { Hono } from "hono";
import { getAllTimezonesHandler } from "./handlers/timezones/get-all-timezones.handler";
import { postCountryHandler } from "./handlers/countries/post-country.handler";
import { getAllCountriesHandler } from "./handlers/countries/get-all-countries.handler";
import { updateCountryHandler } from "./handlers/countries/update-country.handler";
import { deleteCountryHandler } from "./handlers/countries/delete-country.handler";

const commonRoutes = new Hono();

commonRoutes.get("/timezones", ...getAllTimezonesHandler);
commonRoutes.post("/countries", ...postCountryHandler);
commonRoutes.get("/countries", ...getAllCountriesHandler);
commonRoutes.put("/countries/:code", ...updateCountryHandler);
commonRoutes.delete("/countries/:code", ...deleteCountryHandler);

export default commonRoutes;
