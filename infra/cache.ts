import { vpc } from "./vpc";

export const cache = new sst.aws.Redis("ElasticCache", {
  vpc,
  instance: "t3.medium",
  engine: "valkey",
  nodes: 1,
});
export const REDIS_URL = $interpolate`rediss://${cache.username}:${cache.password}@${cache.host}:${cache.port}`;
