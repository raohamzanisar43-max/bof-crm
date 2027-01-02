# Client portal: the built React app only. The host nginx sends /api/v1/portal/ to the web service.
FROM node:22-slim AS build
WORKDIR /app
COPY portal/package.json portal/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY portal/ ./
RUN npm run build

FROM nginx:alpine
COPY deploy/portal-static.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
