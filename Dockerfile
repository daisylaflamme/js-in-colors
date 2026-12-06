# The API (apps/api: Ask Dot and resume-code sync) as one container, for Fly.io (docs/hosting.md,
# ADR 0019). Node 24 runs the TypeScript directly, as `npm run api` does: no build step.
# Pinned like every other version in the repo; move it with .nvmrc's Node line.
FROM node:24.13.0-bookworm-slim

WORKDIR /app
ENV NODE_ENV=production

# The root `dependencies` only (no dev tools), exactly as locked, no install scripts. The server needs
# just hono and @hono/node-server; the Angular runtime packages come along, unused (about 60 MB).
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

# The server, the shared code it imports, and the resolver for its aliases (.dockerignore keeps out
# tests, .env files and everything else).
COPY tsconfig.base.json ./
COPY tools/content/ts-resolve.mjs tools/content/
COPY libs/shared/package.json libs/shared/
COPY libs/shared/src libs/shared/src
COPY apps/api/package.json apps/api/
COPY apps/api/src apps/api/src

# Settings come from the host (fly.toml [env] and `fly secrets`); a key is never baked in.
# Runs as root: Fly mounts the /data volume owned by root, and the machine is a VM of its own.
ENV PORT=3333 PROGRESS_DB_PATH=/data/progress.db
EXPOSE 3333
CMD ["node", "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", "--disable-warning=ExperimentalWarning", "--import", "./tools/content/ts-resolve.mjs", "apps/api/src/main.ts"]
