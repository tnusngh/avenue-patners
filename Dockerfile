FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
COPY .env.prod .env
RUN npm run db:migrate
RUN npm run build


FROM node:22-alpine
WORKDIR /app

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY .env.prod .env

EXPOSE 8000
CMD ["node", "dist/src/index.js"]