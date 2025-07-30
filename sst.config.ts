// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference path="./.sst/platform/config.d.ts" />

export default $config({
  app() {
    return {
      name: "avenue-ticketing-server",
      removal: $app.stage === "production" ? "retain" : "remove",
      protect: $app.stage === "production",
      home: "aws",
      providers: { aws: { region: "us-east-1" } },
    };
  },

  async run() {
    const { vpc } = await import("./infra/vpc");

    const [{ postgres }] = await Promise.all([
      import("./infra/rds"),
      import("./infra/s3"),
      import("./infra/cache"),
      import("./infra/ses"),
    ]);

    await Promise.all([
      import("./infra/service"),
      import("./infra/helpers").then(({ buildAndRunMigrator }) =>
        buildAndRunMigrator(vpc, postgres),
      ),
    ]);
  },
});
