# Build the storefront and the API bundle, then copy only production files into a small image
# that runs as the unprivileged node user.
FROM node:24-alpine AS base
RUN corepack enable
WORKDIR /app

FROM base AS build
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json .node-version ./
COPY tools ./tools
COPY apps/api/package.json apps/api/
COPY apps/mcp/package.json apps/mcp/
COPY apps/web/package.json apps/web/
COPY packages/store/package.json packages/store/
COPY packages/tools/package.json packages/tools/
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm --filter @shop/web build && pnpm --filter @shop/api build \
 && pnpm --filter @shop/api deploy --prod /out/api

FROM node:24-alpine AS run
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8788 \
    DATABASE_PATH=/data/shop.sqlite \
    WEB_DIST=/app/web/dist
WORKDIR /app
COPY --from=build /out/api/node_modules ./node_modules
COPY --from=build /app/apps/api/dist ./dist
COPY --from=build /app/apps/web/dist ./web/dist
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 8788
VOLUME ["/data"]
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8788/health || exit 1
CMD ["node", "dist/main.js"]
