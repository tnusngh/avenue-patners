// import { cache } from "./cache";
import { DATABASE_URL } from "./rds";

export function buildAndRunMigrator(vpc: sst.aws.Vpc, rds: sst.aws.Postgres) {
  // Invoke the migrator every deploy
  // drizzle handles the migration
  const migrator = new sst.aws.Function(
    "MigratorPostgres",
    {
      handler: "lambdas/migrator.handler",
      timeout: "300 seconds",
      // link: [rds, cache],
      link: [rds],
      vpc,
      copyFiles: [{ from: "drizzle", to: "migrations" }],
      environment: {
        DATABASE_URL,
        // REDIS_CLUSTER: String(["production", "dev"].includes($app.stage)),
        // REDIS_HOST: $interpolate`${cache.host}`,
        // REDIS_PORT: $interpolate`${cache.port}`,
        // REDIS_USERNAME: $interpolate`${cache.username}`,
        // REDIS_PASSWORD: $interpolate`${cache.password}`,
      },
      runtime: "nodejs22.x",
    },
    { dependsOn: [rds] },
  );

  if (!$dev) {
    new aws.lambda.Invocation("MigratorInvocation", {
      functionName: migrator.name,
      input: JSON.stringify({ now: new Date().toISOString() }),
    });
  }
}
