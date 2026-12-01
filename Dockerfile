FROM node:24-bookworm AS build
WORKDIR /app
ENV PUPPETEER_SKIP_DOWNLOAD=true PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
COPY package*.json ./
COPY backend/package.json backend/package.json
COPY backend/scripts backend/scripts
COPY my-app/package.json my-app/package.json
COPY mobile-app/package.json mobile-app/package.json
RUN npm ci -w backend -w my-app --no-audit --no-fund
COPY backend backend
COPY my-app my-app
ENV VITE_API_URL=https://backend.mymindyard.com
RUN npm run build -w backend && npm run build -w my-app

FROM node:24-bookworm-slim AS api
RUN apt-get update && apt-get install -y --no-install-recommends chromium ca-certificates && rm -rf /var/lib/apt/lists/*
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium NODE_ENV=production
WORKDIR /app/backend
COPY --from=build /app/node_modules /app/node_modules
COPY --from=build /app/backend /app/backend
RUN mkdir -p storage upload .whatsapp-auth .wwebjs_cache /app/backups && chown -R node:node storage upload .whatsapp-auth .wwebjs_cache /app/backups
USER node
CMD ["node", "dist/server.js"]

FROM caddy:2-alpine AS web
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/my-app/dist /srv
