FROM oven/bun:1 AS build
WORKDIR /app
COPY package.json bun.lock bunfig.toml ./
RUN bun install --frozen-lockfile
COPY src ./src
COPY apps/admin ./apps/admin
RUN bun x vite build --config apps/admin/vite.config.mts

FROM nginx:alpine
ENV REELCAST_ADMIN_DEFAULT=v2
ENV NGINX_ENVSUBST_FILTER=^REELCAST_ADMIN_DEFAULT$
COPY apps/admin/nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /app/apps/admin/dist /usr/share/nginx/html
