# syntax=docker/dockerfile:1

FROM node:24-bookworm-slim AS base
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
# The token exists only for this RUN: it is written to a throwaway user-level npmrc
# (never the project .npmrc) that is deleted before the layer is committed.
RUN --mount=type=secret,id=npm_token,env=NODE_AUTH_TOKEN \
    set -eu; \
    export NPM_CONFIG_USERCONFIG=/tmp/npmrc; \
    trap 'rm -f /tmp/npmrc' EXIT; \
    printf '//npm.pkg.github.com/:_authToken=%s\n' "$NODE_AUTH_TOKEN" > /tmp/npmrc; \
    pnpm fetch

FROM deps AS build
COPY tsconfig.json vite.config.ts vitest.config.ts index.html ./
COPY public ./public
COPY src ./src
RUN pnpm install --offline --frozen-lockfile && pnpm build
# The development placeholder must never be servable; the entrypoint writes the real
# config outside the document root.
RUN rm -f dist/config.js

FROM nginxinc/nginx-unprivileged:1.30.6-alpine AS runtime
ENV API_URL="" \
    API_WS_URL="" \
    NGINX_ENVSUBST_FILTER='^(API_URL|API_WS_URL)$' \
    NGINX_ENVSUBST_OUTPUT_DIR=/tmp/gf/conf
COPY docker/nginx.conf /etc/nginx/nginx.conf
COPY docker/site.conf.template docker/security-headers.inc.template /etc/nginx/templates/
COPY --chmod=755 docker/write-config.sh /docker-entrypoint.d/05-write-config.sh
COPY --chmod=755 docker/ws-url.envsh /docker-entrypoint.d/06-ws-url.envsh
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/index.html"]
