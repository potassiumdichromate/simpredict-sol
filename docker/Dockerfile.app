# docker/Dockerfile.app
# Multi-stage build for the SimPredict Next.js frontend

# -----------------------------------------------------------------------
# Dependencies stage
# -----------------------------------------------------------------------
FROM node:20-alpine AS deps

WORKDIR /app

RUN apk add --no-cache libc6-compat python3 make g++

COPY package.json yarn.lock ./
COPY app/package.json ./app/
COPY sdk/package.json ./sdk/

RUN yarn install --frozen-lockfile

# -----------------------------------------------------------------------
# Builder stage
# -----------------------------------------------------------------------
FROM node:20-alpine AS builder

WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/app/node_modules ./app/node_modules

COPY . .

# Build SDK
RUN yarn workspace simpredict-sdk build

# Build Next.js app
ENV NEXT_TELEMETRY_DISABLED=1
RUN yarn workspace simpredict-app build

# -----------------------------------------------------------------------
# Runner stage
# -----------------------------------------------------------------------
FROM node:20-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

RUN apk add --no-cache dumb-init

RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs

# Copy public assets
COPY --from=builder /app/app/public ./app/public

# Copy Next.js build output (standalone mode)
COPY --from=builder --chown=nextjs:nodejs /app/app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/app/.next/static ./app/.next/static

USER nextjs

EXPOSE 3000

ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
    CMD wget -qO- http://localhost:3000/api/health || exit 1

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "app/server.js"]
