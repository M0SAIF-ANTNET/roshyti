# syntax=docker/dockerfile:1
# --- dependencies ---------------------------------------------------------
FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# --- build ----------------------------------------------------------------
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json package-lock.json tsconfig.json tsconfig.build.json tsconfig.seed.json ./
COPY prisma ./prisma
COPY src ./src
RUN npx prisma generate \
 && npm run build \
 && npm prune --omit=dev

# --- runtime --------------------------------------------------------------
FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/dist-seed ./dist-seed
COPY --from=build /app/prisma ./prisma
COPY package.json ./
RUN mkdir -p /app/uploads/prescriptions && chown -R node:node /app
USER node
EXPOSE 4000
# Migrations run before the API starts; the container is idempotent on restart.
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]
