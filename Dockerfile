FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
COPY .env.prod .env
RUN npm run db:migrate
RUN NODE_OPTIONS='--max-old-space-size=512' npm run build


FROM node:22-alpine
WORKDIR /app

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json
COPY .env.prod .env

RUN npm run permission-seeding

EXPOSE 8000
CMD ["node", "dist/src/index.js"]