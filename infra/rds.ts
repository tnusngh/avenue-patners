import { vpc } from "./vpc";

export const postgres = new sst.aws.Postgres("Postgres", {
  vpc,
  version: "17.4",
  password: process.env.POSTGRES_PASSWORD!,
  username: process.env.POSTGRES_USERNAME!,
  database: process.env.POSTGRES_DATABASE!,
  transform: {
    instance(args) {
      args.publiclyAccessible = true;
    },
  },
});

export const DATABASE_URL = $interpolate`postgresql://${postgres.username}:${postgres.password}@${postgres.host}:${postgres.port}/${postgres.database}`;
