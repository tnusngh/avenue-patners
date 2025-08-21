FROM node:22-bullseye-slim AS base
FROM base AS builder

WORKDIR /app

COPY package*json tsconfig.build.json tsconfig.json ./
COPY src ./src
COPY drizzle.config.ts* ./
COPY drizzle ./drizzle

# Copy over generated types
COPY sst-env.d.ts* ./

RUN npm ci && \
  npm run build && \
  # Generate drizzle.config.json from TypeScript config
  npx drizzle-kit generate:config --config=drizzle.config.ts --output=drizzle.config.json && \
  npm prune --production

FROM base AS runner
WORKDIR /app

RUN addgroup --system --gid 1001 nodejs && \
  adduser --system --uid 1001 hono

COPY --from=builder --chown=hono:nodejs /app/node_modules /app/node_modules
COPY --from=builder --chown=hono:nodejs /app/dist /app/dist
COPY --from=builder --chown=hono:nodejs /app/package.json /app/package.json
COPY --from=builder --chown=hono:nodejs /app/drizzle.config.json /app/drizzle.config.json
COPY --from=builder --chown=hono:nodejs /app/drizzle /app/drizzle

USER hono
EXPOSE 8000

CMD ["node", "/app/dist/src/index.js"]
