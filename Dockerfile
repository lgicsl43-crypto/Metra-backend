# ── Stage 1: Build ────────────────────────────────────────────────────────────
FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci --ignore-scripts

COPY tsconfig*.json nest-cli.json ./
COPY src ./src

RUN npm run build

# Prune dev dependencies
RUN npm prune --production

# ── Stage 2: Production image ─────────────────────────────────────────────────
FROM node:20-alpine AS production

# Non-root user for security
RUN addgroup -S metra && adduser -S metra -G metra

WORKDIR /app

# Copy built artefacts and production node_modules only
COPY --from=builder --chown=metra:metra /app/dist ./dist
COPY --from=builder --chown=metra:metra /app/node_modules ./node_modules
COPY --from=builder --chown=metra:metra /app/package.json ./

USER metra

EXPOSE 3000

# Healthcheck — Railway and other platforms use this
HEALTHCHECK --interval=30s --timeout=10s --start-period=15s --retries=3 \
  CMD wget -qO- http://localhost:3000/api/v1/health || exit 1

CMD ["node", "dist/main"]
