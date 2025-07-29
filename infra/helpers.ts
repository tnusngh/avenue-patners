import { DATABASE_URL } from "./rds";

export function buildAndRunMigrator(vpc: sst.aws.Vpc, rds: sst.aws.Postgres) {
  // Invoke the migrator every deploy
  // drizzle handles the migration
  const migrator = new sst.aws.Function(
    "MigratorPostgres",
    {
      handler: "lambdas/migrator.handler",
      timeout: "300 seconds",
      link: [rds],
      vpc: ["production", "dev"].includes($app.stage) ? vpc : undefined,
      copyFiles: [{ from: "drizzle", to: "migrations" }],
      environment: { DATABASE_URL },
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
