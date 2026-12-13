# Builds the CMS, then serves it (and proxies the API) with Caddy.
FROM node:22-alpine AS build
WORKDIR /src
COPY cms/package.json cms/package-lock.json cms/
RUN cd cms && npm ci --no-audit --no-fund
ARG VITE_ADMIN_URL=/admin/
ENV VITE_ADMIN_URL=$VITE_ADMIN_URL
COPY cms cms
RUN cd cms && npm run build

FROM caddy:2-alpine
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /src/cms/dist /srv/cms
