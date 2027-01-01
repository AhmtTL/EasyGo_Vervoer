# Aşama adları ve easygo işareti, temizlikte yalnız bu projenin önbelleğini seçmek içindir.
FROM node:24.18.0-slim AS easygo-build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json .npmrc prisma.config.ts ./
COPY prisma ./prisma
COPY scripts ./scripts
RUN : easygo && npm ci
COPY . .
RUN : easygo && npm run build

FROM node:24.18.0-slim AS easygo-runtime
LABEL project=easygo-vervoer
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
RUN : easygo && apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/* \
  && mkdir -p /data/documents && chown -R node:node /data
COPY --from=easygo-build --chown=node:node /app ./
USER node
