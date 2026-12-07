# Builds the CMS and the certificate portal, then serves them (and proxies the API) with Caddy.
FROM node:22-alpine AS build
WORKDIR /src
COPY cms/package.json cms/package-lock.json cms/
RUN cd cms && npm ci --no-audit --no-fund
COPY portal/package.json portal/package-lock.json portal/
RUN cd portal && npm ci --no-audit --no-fund
ARG VITE_ADMIN_URL=/admin/
ENV VITE_ADMIN_URL=$VITE_ADMIN_URL
COPY cms cms
COPY portal portal
RUN cd cms && npm run build && cd ../portal && npm run build

FROM caddy:2-alpine
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /src/cms/dist /srv/cms
COPY --from=build /src/portal/dist /srv/portal
