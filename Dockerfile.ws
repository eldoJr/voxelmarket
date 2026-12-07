# Real-time collaboration server (WebSocket + tRPC subscriptions).
# Build:  docker build -f Dockerfile.ws -t voxelmarket-ws .
# Run:    docker run -p 3001:3001 --env-file .env voxelmarket-ws

FROM node:22-alpine AS base
RUN apk add --no-cache openssl libc6-compat
WORKDIR /app

FROM base AS build
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npx prisma generate && npm run build:ws && npm prune --omit=dev

FROM base AS runner
ENV NODE_ENV=production PORT=3001
RUN addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /app/package.json ./
COPY --from=build --chown=app:app /app/node_modules ./node_modules
COPY --from=build --chown=app:app /app/dist ./dist
USER app
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD wget -qO- "http://127.0.0.1:${PORT}/health" || exit 1
CMD ["node", "--enable-source-maps", "dist/ws.js"]
