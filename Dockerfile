# syntax=docker/dockerfile:1

# Образ для локального запуска полного стека Study-Buddy:
# Next.js приложение + Prisma CLI (для сервиса миграций).
# Сборка из корня репозитория: `docker compose build`.

FROM node:22-alpine AS base
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# Зависимости ставятся отдельным слоем, чтобы кэшировать их между сборками.
FROM base AS deps
COPY src/package.json src/package-lock.json ./
COPY src/apps/web/package.json ./apps/web/package.json
COPY src/packages/db/package.json ./packages/db/package.json
COPY src/packages/lib/package.json ./packages/lib/package.json
COPY src/packages/ui/package.json ./packages/ui/package.json
COPY src/packages/eslint-config/package.json ./packages/eslint-config/package.json
COPY src/packages/typescript-config/package.json ./packages/typescript-config/package.json
RUN npm ci

FROM deps AS builder
COPY src/ ./
# Prisma Client генерируется из схемы. Реальная БД на этапе сборки не нужна:
# DATABASE_URL задаётся заглушкой, чтобы клиент корректно инициализировался.
ENV DATABASE_URL="postgresql://build:build@localhost:5432/build"
RUN npx prisma generate --schema packages/db/prisma/schema.prisma
RUN npm run build --workspace web

FROM base AS runner
ENV NODE_ENV=production
# Копируем весь workspace: нужны собранный .next, node_modules и Prisma CLI
# для сервиса миграций.
COPY --from=builder /app ./
EXPOSE 3000
CMD ["npm", "run", "start", "--workspace", "web"]
