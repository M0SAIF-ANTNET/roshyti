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
# The two placeholders exist only so `prisma generate` can read a complete
# datasource block at image-build time; nothing connects with them. Real values
# are injected at run time (Neon's pooled and direct strings).
RUN DATABASE_URL="postgresql://build:build@127.0.0.1:5432/build" \
    DATABASE_URL_UNPOOLED="postgresql://build:build@127.0.0.1:5432/build" \
    npx prisma generate \
 && npm run build \
 && npm prune --omit=dev

# --- runtime --------------------------------------------------------------
FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production \
    PORT=4000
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
# PORT is the port this image listens on by default. On Vercel every container in
# the project shares one PORT project variable, so the deploy sets it to 8080
# for all three services; here it stays 4000 for docker compose.
#
# Migrations are applied out-of-band, not on the boot path: a failing or blocked
# migrate step takes the whole API down with it. Run `prisma migrate deploy`
# against DATABASE_URL_UNPOOLED (see prisma/schema.prisma) before a release, then
# let the container do nothing but serve.
CMD ["node", "dist/main.js"]
