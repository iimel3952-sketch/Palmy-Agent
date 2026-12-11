# Palmy Agent Fastify + TypeScript API gateway — Cloud Run image.
# Build context: backend/   docker build -t palmy-agent-backend backend/
# The app talks to this service only; it calls the Python agent service
# (PYTHON_AGENT_URL). Secrets are injected by Cloud Run from Secret
# Manager at runtime — never baked into the image.
FROM node:24-bookworm-slim AS build
WORKDIR /app
# better-sqlite3 is a native module and may need a compiler toolchain.
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
COPY package.json ./
RUN npm install --no-audit --no-fund
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8080 \
    DATABASE_PATH=/tmp/palmy-agent.db
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
# Drizzle migrations run on startup (backend/drizzle/*.sql).
COPY drizzle ./drizzle
EXPOSE 8080
USER node
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/index.js"]
