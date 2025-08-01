import { vpc } from "./vpc";

export const postgres = new sst.aws.Postgres("Postgres", {
  vpc,
  version: "17.4",
});

export const DATABASE_URL = $interpolate`postgresql://${postgres.username}:${postgres.password}@${postgres.host}:${postgres.port}/${postgres.database}`;
