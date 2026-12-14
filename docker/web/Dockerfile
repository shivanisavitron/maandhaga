# Builds a Vite app (APP=storefront|admin) and serves it with nginx, proxying the API to the backend.
FROM node:22 AS build
ARG APP
WORKDIR /app
COPY ${APP}/package*.json ./
RUN npm ci
COPY ${APP} .
RUN npm run build

FROM nginx:alpine
COPY docker/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
