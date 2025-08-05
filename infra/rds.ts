import { vpc } from "./vpc";

export const postgres = new sst.aws.Postgres("Postgres", {
  vpc,
  version: "17.4",
  transform: {
    instance(args) {
      args.publiclyAccessible = true;
    },
    subnetGroup(args) {
      // Use public subnets only for dev stage
      if ($app.stage === "dev") {
        args.subnetIds = vpc.publicSubnets;
      }
    },
  },
});

export const DATABASE_URL = $interpolate`postgresql://${postgres.username}:${postgres.password}@${postgres.host}:${postgres.port}/${postgres.database}`;
