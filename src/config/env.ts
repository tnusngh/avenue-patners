import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";

export const env = createEnv({
	server: {
		PORT: z.number().optional().default(8000),
	},
	runtimeEnvStrict: {
		PORT: process.env.PORT,
	},
});
