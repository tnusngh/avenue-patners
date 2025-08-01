import { vpc } from "./vpc";

export const cache = new sst.aws.Redis("ElasticCache", {
  vpc,
  instance: "t3.medium",
  engine: "valkey",
  nodes: 1,
});
