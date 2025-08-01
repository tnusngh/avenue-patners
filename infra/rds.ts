import { vpc } from "./vpc";

export const postgres = new sst.aws.Postgres("Postgres", {
  vpc,
  version: "17.4",
  transform: {
    instance(args) {
      args.publiclyAccessible = true;
    },
  },
});

export const DATABASE_URL = $interpolate`postgresql://${postgres.username}:${postgres.password}@${postgres.host}:${postgres.port}/${postgres.database}`;
