import { vpc } from "./vpc";

export const cache = new sst.aws.Redis("ElasticCache", {
  vpc,
  engine: "valkey",
  instance: $app.stage === "production" ? "t3.medium" : "t4g.micro",
  nodes: $app.stage === "production" ? 3 : 1,
});
