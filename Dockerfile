# Stage 1: Install deps & build static bundle with Bun + Rsbuild
FROM oven/bun:1-alpine AS builder
WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY . .
RUN bun run build

# Stage 2: Serve static assets + Turso DB API via Bun.serve on port 8080
FROM oven/bun:1-alpine
WORKDIR /app

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server.ts ./server.ts
COPY --from=builder /app/src/server ./src/server
COPY --from=builder /app/schema.sql ./schema.sql

ENV PORT=8080
EXPOSE 8080
CMD ["bun", "run", "server.ts"]
