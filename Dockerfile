FROM node:22-bullseye-slim AS base
FROM base AS builder

WORKDIR /app

COPY package*json tsconfig.build.json tsconfig.json ./
COPY src ./src
COPY drizzle.config.ts* ./
COPY drizzle ./drizzle
COPY scripts ./scripts

# Copy over generated types
COPY sst-env.d.ts* ./

RUN npm ci && \
  npm run build && \
  npm prune --production

FROM base AS runner
WORKDIR /app

RUN addgroup --system --gid 1001 nodejs && \
  adduser --system --uid 1001 hono

COPY --from=builder --chown=hono:nodejs /app/node_modules /app/node_modules
COPY --from=builder --chown=hono:nodejs /app/dist /app/dist
COPY --from=builder --chown=hono:nodejs /app/package.json /app/package.json
COPY --from=builder --chown=hono:nodejs /app/drizzle ./drizzle
COPY --from=builder --chown=hono:nodejs /app/scripts ./scripts

USER hono
EXPOSE 8000

# Run migrations first, then start the app
CMD ["sh", "-c", "npm run migrate:prod && npm start"]
