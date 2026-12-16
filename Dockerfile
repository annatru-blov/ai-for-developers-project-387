# syntax=docker/dockerfile:1
# One image: Fastify serves the built frontend and the contract API under /api on $PORT.
# Versions match mise.toml.
ARG NODE_VERSION=26.15.0
ARG PNPM_VERSION=12.29.0

FROM node:${NODE_VERSION}-slim AS base
ARG PNPM_VERSION
RUN npm install --global "pnpm@${PNPM_VERSION}"
WORKDIR /app
# Workspace manifests only, so the dependency layers stay cached while the sources change.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
COPY spec/package.json spec/
COPY e2e/package.json e2e/

# The frontend bundle. Generated code (SDK, OpenAPI) is committed, so nothing is generated here.
FROM base AS frontend
RUN pnpm install --frozen-lockfile --filter frontend
COPY frontend/ frontend/
RUN pnpm --filter frontend build

# Runtime dependencies of the backend only: no tsx, Vitest or TypeScript.
FROM base AS backend-deps
RUN pnpm install --frozen-lockfile --prod --filter backend

FROM node:${NODE_VERSION}-slim
ENV NODE_ENV=production \
    PORT=3000 \
    STATIC_DIR=/app/frontend/dist
WORKDIR /app
COPY --from=backend-deps /app/node_modules node_modules/
COPY --from=backend-deps /app/backend/node_modules backend/node_modules/
COPY backend/package.json backend/
COPY backend/src backend/src/
COPY --from=frontend /app/frontend/dist frontend/dist/
USER node
WORKDIR /app/backend
EXPOSE 3000
# Node runs the TypeScript sources directly (type stripping).
CMD ["node", "src/server.ts"]
