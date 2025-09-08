import { Hono } from "hono";
import { postCampaignAudienceExportHandler } from "./handlers/post-campaign-audience-export";

const marketingRouter = new Hono();

// Campaign audience export
marketingRouter.post("/campaign-audience/export", ...postCampaignAudienceExportHandler);

export default marketingRouter;
