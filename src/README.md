# shadcn/ui monorepo template

This is a Next.js monorepo template with shadcn/ui.

## Adding components

To add components to your app, run the following command at the root of your `web` app:

```bash
pnpm dlx shadcn@latest add button -c apps/web
```

This will place the ui components in the `packages/ui/src/components` directory.

## Using components

To use the components in your app, import them from the `ui` package.

```tsx
import { Button } from "@workspace/ui/components/button";
```

## Локальный запуск

Переменные окружения описаны в `.env.example` в корне репозитория и в `ARCHITECTURE.md` (раздел 5).

### ИИ-чат

Для ИИ-чата задайте `AI_PROVIDER` (`gigachat` или `routerai`), ключи `GIGACHAT_*` или `ROUTERAI_*`, а также лимиты `AI_DAILY_TOKEN_LIMIT` и `AI_RATE_LIMIT_PER_MINUTE`. Подробные шаги проверки — в корневом `README.md`, раздел «ИИ-чат: настройка и проверка».

### Вариант 1: Docker Compose (приложение + PostgreSQL)

Нужен запущенный Docker Engine (Docker Desktop).

```bash
# из корня репозитория
docker compose up --build
```

Compose поднимает:

- `db` — PostgreSQL 16 с volume `db-data`;
- `migrate` — одноразовый контейнер, применяющий `prisma migrate deploy`;
- `app` — Next.js на http://localhost:3000.

Параметры можно переопределить в `.env` в корне репозитория:

```env
POSTGRES_USER=postgres
POSTGRES_PASSWORD=postgres
POSTGRES_DB=study_buddy
POSTGRES_PORT=5432
APP_PORT=3000
AUTH_SECRET=change-me-to-a-long-random-string
APP_URL=http://localhost:3000
```

Остановка: `docker compose down`. Удаление данных БД: `docker compose down -v`.

### Вариант 2: вручную

1. `npm install` из каталога `src`.
2. Поднять PostgreSQL и указать `DATABASE_URL` в `packages/db/.env` (для миграций) и в `apps/web/.env.local` (для рантайма).
3. `cd packages/db && npx prisma migrate dev`.
4. Задать `AUTH_SECRET` и `APP_URL` в `apps/web/.env.local`.
5. `npm run dev` из `src`, открыть http://localhost:3000.

### Production: обязательный `AUTH_SECRET`

`AUTH_SECRET` — секрет подписи сессионной cookie. Требования:

- длина **не менее 16 символов**;
- переменная **обязательна в production** (`NODE_ENV=production`), без неё приложение не может подписывать сессии.

Поведение при отсутствии `AUTH_SECRET` в production:

- публичные страницы `/`, `/login`, `/register`, `/forgot-password`, `/403` отвечают `200` и не показывают пустой экран — пришедший из браузера токен просто считается недействительным;
- при попытке создать сессию (вход в аккаунт) `getAuthSecret()` предсказуемо бросает ошибку (`fail fast`): `AUTH_SECRET не настроен: задайте переменную окружения длиной не менее 16 символов`.

Задайте переменную в окружении хостинга (например, Vercel → Environment Variables) до первого деплоя.
