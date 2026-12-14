# Архитектура проекта

## 1. Общий обзор

Проект представляет собой **монолитное приложение** на Next.js (App Router), развернутое на Vercel. Мы используем монорепозиторий для разделения UI-компонентов и бизнес-логики. Микросервисы, очереди и отдельный бэкенд **не используются** (см. `AGENTS.md`).

## 2. Структура репозитория (монорепозиторий)

```text
.
├── apps/
│   └── web/                  # Основное Next.js приложение (App Router)
│       ├── app/              # Роуты, страницы, layouts
│       │   ├── (auth)/       # Группировка роутов авторизации
│       │   ├── (dashboard)/  # Защищенные роуты (календарь, ИИ, маркетплейс)
│       │   ├── admin/        # Админ-панель
│       │   └── api/          # Route Handlers (только если Server Actions недостаточно)
│       ├── components/       # Специфичные для приложения компоненты
│       ├── lib/              # Утилиты, хелперы, клиенты (prisma, ai, auth)
│       └── actions/          # Server Actions (мутации данных)
├── packages/
│   ├── ui/                   # Общие компоненты shadcn/ui (Base UI)
│   ├── db/                   # Схема Prisma и клиент для БД
│   └── config/               # Общие конфиги (eslint, tsconfig, tailwind)
├── package.json              # Корневой package.json (Turborepo)
└── turbo.json                # Конфигурация Turborepo
```

## 3. Схема базы данных (Prisma)

Основные сущности и связи. Полная схема находится в `packages/db/prisma/schema.prisma`.

### Иерархия и пользователи
- **University** (1) → (N) **Institute**
- **Institute** (1) → (N) **Faculty**
- **Faculty** (1) → (N) **Group**
- **Group** (1) → (N) **User** (студенты и староста)
- **User**: `id`, `email`, `name`, `role` (ADMIN, TEACHER, HEADMAN, STUDENT), `groupId`, `programId` (nullable), `mustChangePassword` (обязательная смена пароля после bootstrap), `pointsBalance`, `avatarData`/`avatarMimeType`/`avatarUpdatedAt` (аватар хранится в БД, Issue #56).

### Образовательные программы (Issue #54)
- **StudyProgram**: `id`, `urfuId` (уникальный id программы на сайте УрФУ), `directionCode` (код направления, например `09.03.01`, **не уникален**), `programName`, `directionName`, `year`, `createdAt`, `updatedAt`. Загружается из каталога `programms.edu.urfu.ru`; идемпотентный импорт обновляет записи по `urfuId`.
- **ProgramDocument**: `id`, `programId` (StudyProgram), `title` (может повторяться), `sourcePath` (путь файла на сайте УрФУ), `data` (PDF в БД, `bytea`), `sizeBytes`, `createdAt`, `updatedAt`. Уникальность — по `(programId, sourcePath)`, поэтому повторное скачивание перезаписывает запись, а не дублирует. У записей без `data` (созданы до Issue #56) файл нужно скачать заново.
- **User.programId** — выбранная пользователем образовательная программа (`onDelete: SetNull`).

### Задания и дедлайны
- **Task**: персональная задача календаря: `id`, `title`, `description` (nullable), `startDate` (date), `endDate` (date), `userId` (User), `createdAt`, `updatedAt`. Пользователь видит, редактирует и удаляет только свои задачи — проверка владельца выполняется на сервере. Даты можно менять перетаскиванием/растягиванием на календаре через Server Action `updateTaskPeriodAction`. **Приоритет задачи не хранится в БД** — он пересчитывается на лету функцией `calculateTaskPriority` из `@workspace/lib` по текущей дате и используется только для окрашивания (красный/жёлтый/зелёный).
- **TaskFile**: `id`, `taskId`, `fileUrl`. В схеме и коде пока не реализовано — отдельная задача.

### Поинты и геймификация
- **PointTransaction**: `id`, `userId`, `taskId`, `amount`, `createdAt`, `availableAt` (дата, когда можно тратить — следующий день).
- **Achievement**: `id`, `userId`, `type`, `unlockedAt`.
- **MarketplaceItem**: `id`, `title`, `description`, `cost`, `isActive` (фиктивные награды от админа).
- **Redemption**: `id`, `userId`, `itemId`, `createdAt` (история обменов, для MVP можно без остатков).

### ИИ-помощник
- **AIChat**: `id`, `userId`, `taskId` (nullable, если личная задача), `createdAt`.
- **AIMessage**: `id`, `chatId`, `role` (USER, ASSISTANT), `content`, `tokensUsed`, `isSolutionRequest` (boolean).
- **AILog**: `id`, `userId`, `taskId`, `prompt`, `response`, `tokensUsed`, `createdAt` (для админа и преподавателя).

## 4. Ключевые технические решения

### 4.1. Аутентификация и авторизация
- **Auth:** собственная реализация на Prisma: поле `User.passwordHash` (scrypt из `node:crypto`), Server Actions в `apps/web/actions/`. Supabase Auth не используется — решение зафиксировано в Issue #3.
- **Сессия:** подписанная HMAC-SHA256 cookie (`httpOnly`, `SameSite=Lax`, 7 дней). Данные пользователя всегда перечитываются из БД.
- **Защита роутов:** `apps/web/proxy.ts` (в Next.js 16 файл `middleware.ts` переименован в `proxy.ts`) выполняет оптимистичную проверку сессии и роли; окончательная проверка — на страницах и внутри Server Actions. Для ролевых разделов (`/admin`, `/teacher`) proxy сверяет роль с БД, поэтому смена роли применяется со следующего запроса без перелогина.
- **Роли:** матрица доступа в `@workspace/lib` (`ROUTE_ACCESS_RULES`): `/admin` — только `ADMIN`; `/teacher` — `TEACHER` и `ADMIN`; `/dashboard`, `/calendar`, `/tasks`, `/profile` и `/change-password` — любая авторизованная роль.
- **Bootstrap-администратор:** `packages/db/prisma/seed-admin.mjs` идемпотентно создаёт `ADMIN`, только если в системе нет ни одного администратора. Email/пароль берутся из `ADMIN_EMAIL` / `ADMIN_PASSWORD` (по умолчанию `admin@admin.local` / `admin`), хеш — тот же scrypt-формат. Созданному пользователю выставляется `mustChangePassword`, поэтому при первом входе `requireUser` перенаправляет на `/change-password` и защищённые разделы недоступны до смены пароля. В `docker-compose.yml` seed запускается после миграций, `app` стартует после успешного seed.
- **Управление ролями:** страница `/admin/users` и Server Action `updateUserRoleAction`. Роль валидируется через Zod; нельзя изменить собственную роль и понизить последнего `ADMIN`.
- **Сброс пароля:** одноразовый токен в БД (хранится sha-256 хеш, TTL 1 час). Отправка письма пока не подключена: в dev ссылка логируется и показывается на странице, в production требуется провайдер писем — отдельная задача.

### 4.2. Работа с данными
- **Чтение:** Server Components (прямые запросы через Prisma Client из `packages/db`).
- **Мутации:** Server Actions в `apps/web/actions/`. Валидация через Zod.
- **Кэширование:** Используем встроенный кэш Next.js (`revalidatePath`, `revalidateTag`). Redis не используем.

### 4.3. ИИ-помощник
- **Провайдеры:** единый интерфейс `apps/web/lib/ai/provider.ts` (`AIProvider.chat`) и выбор через `AI_PROVIDER`: `gigachat` (по умолчанию) или `routerai`. UI, Server Actions и БД работают только с этим интерфейсом и не знают о конкретном провайдере. Неизвестное значение `AI_PROVIDER` приводит к `AIProviderConfigError` с перечнем допустимых значений.
- **GigaChat** (`apps/web/lib/ai/gigachat.ts`): собственный адаптер на `fetch`. OAuth `POST /api/v2/oauth` (Basic-ключ `client_id:client_secret`, заголовок `RqUID`, scope, токен на 30 минут с кешем), затем OpenAI-совместимый `POST /v1/chat/completions` на `https://api.giga.chat`. Российский корневой сертификат подключается через `NODE_EXTRA_CA_CERTS` на уровне процесса. Если GigaChat недоступен из-за гео-блока или TLS (`403`/сетевая ошибка), он получает статус `blocked`, а основным провайдером становится RouterAI (`AI_PROVIDER=routerai`).
- **RouterAI** (`apps/web/lib/ai/routerai.ts`): OpenAI-совместимый `POST /api/v1/chat/completions` с Bearer-ключом. Отличия провайдеров скрыты за общим интерфейсом, контракты БД не меняются.
- **Контекст:** В промпт передается описание задания (title, description, type, deadline) и история чата. **Общий чат** (`scope: 'general'`, Issue #60) строится без контекста задачи: используется отдельный системный промпт «учебный помощник», где прямо указано, что чат не привязан к задаче и что RAG по учебному плану не подключён. Контекст задания при `scope: 'general'` не читается вовсе.
- **Режимы чата:** `POST /api/ai/chat` и `GET /api/ai/chat` принимают режим `scope: 'task' | 'general'` (без `scope` — обратная совместимость: `task`). Режим `task` требует `taskId`; режим `general` его запрещает, иначе непонятно, какую историю загружать и какой промпт строить. Общий чат — один на пользователя: `AIChat.taskId = null`, единственность защищает частичный уникальный индекс `(userId) WHERE taskId IS NULL` (миграция `20261214200000_general_ai_chat`), создание — через повтор чтением при конфликте `P2002`, чтобы гонка запросов не дала дубль. Панель на `/dashboard`: общий чат в правой колонке, на мобильном — в `Sheet`; контент страницы расширяется до 80% ширины вьюпорта, шапка остаётся `max-w-5xl`.
- **Учёт токенов:** `usage` провайдера записывается в `tokensUsed`. Если провайдер не отдал usage, `apps/web/lib/ai/usage.ts` считает fallback `ceil(количество символов / 3.5)` и помечает результат флагом `estimated`.
- **Проверка провайдеров:** unit-тесты работают на mock `fetch`; живой запрос запускается командой `cd src/apps/web && npm run test:ai:live` при наличии ключей и выводит в лог модель, `tokensUsed` и признак `estimated` без ключей. При гео-блоке GigaChat (`403`) фиксируем статус `blocked` и переключаем `AI_PROVIDER=routerai` как основной.
- **Логирование:** Каждый запрос пишется в `AILog`. `AILog` и UI логов для админа/преподавателя отложены до отдельной задачи; в текущем срезе пишется только `AIMessage.tokensUsed`.
- **Лимиты:** `AI_RATE_LIMIT_PER_MINUTE` ограничивает число запросов пользователя в фиксированном 60-секундном окне (таблица `RateLimit`, атомарный `INSERT ... ON CONFLICT`), `AI_DAILY_TOKEN_LIMIT` — сумму `tokensUsed` за сутки **по UTC** (сброс в 00:00 UTC), `AI_CHAT_HISTORY_LIMIT` — сколько последних сообщений уходит в промпт (полная история остаётся в БД), `AI_CHAT_TIMEOUT_MS` — таймаут запроса к провайдеру. Дневной лимит считается по `AIMessage.tokensUsed` всех чатов пользователя. При превышении возвращается `429` с `Retry-After`; провайдер не вызывается.
- **Тесты:** unit-тесты покрывают guard, Zod-валидацию, выбор провайдера, usage, rate limit и дневной лимит; integration-тесты — mock-провайдера, IDOR, лимиты и усечение истории; UI-тесты — markdown/формулы, XSS и панель. Сквозной сценарий «описание → стрим → сохранение → лимит» проверяется на mock-провайдере без реальной сети и реальной БД (`apps/web/app/api/ai/chat/chat-flow.e2e.test.ts`).
- **Готовое решение:** Если пользователь явно просит решение, флаг `isSolutionRequest` ставится в `true`, и запрос логируется отдельно для доступа преподавателя.

### 4.4. Геймификация и маркетплейс
- **Начисление поинтов:** Только после подтверждения преподавателем (`Task.status = CONFIRMED`). Создается `PointTransaction` с `availableAt = createdAt + 1 day`.
- **Баланс:** Вычисляется как сумма `PointTransaction.amount`, где `availableAt <= now()`.
- **Обмен:** Создается `Redemption`, баланс уменьшается. Остатки не учитываются (MVP).

### 4.5. Файлы
- **Хранилище:** PostgreSQL (`bytea`) через Prisma. Внешний файловый сервис и бакеты не используются (Issue #56).
- **Аватары:** байты, MIME-тип и время обновления хранятся в `User.avatarData` / `avatarMimeType` / `avatarUpdatedAt`. UI получает ссылку `/api/avatars/<id>?v=<время обновления>`, файл отдаёт маршрут `app/api/avatars/[userId]/route.ts`. Замена аватара перезаписывает файл в той же записи, удаление очищает поля — показываются инициалы. Лимит — 5 МБ, форматы JPEG, PNG, WebP.
- **Документы программ:** PDF скачиваются с сайта УрФУ и сохраняются в `ProgramDocument.data`, размер — в `sizeBytes`. Публичная ссылка `/api/program-documents/<id>` отдаёт файл с `Content-Type: application/pdf` через маршрут `app/api/program-documents/[id]/route.ts`. Повторная загрузка обновляет ту же запись (`upsert` по `(programId, sourcePath)`), подписи `.sig` не скачиваются. Лимит файла — 20 МБ (Issue #54, #56).
- **Загрузка:** Через Server Action с использованием `FormData`.

> **История:** до Issue #56 файлы хранились в Supabase Storage (публичные бакеты `avatars` и `program-documents`), поля `User.avatarUrl`, `ProgramDocument.storagePath` и `publicUrl` удалены миграцией `20261214150000_store_files_in_db`.

## 5. Переменные окружения (.env)

```env
# Database
DATABASE_URL="postgresql://..."

# Auth
AUTH_SECRET="..."          # секрет подписи cookie, минимум 16 символов, обязателен в production
APP_URL="http://localhost:3000"  # базовый адрес для ссылок сброса пароля

# Bootstrap-администратор (seed при развёртывании)
ADMIN_EMAIL="admin@admin.local"
ADMIN_PASSWORD="admin"

# AI
AI_PROVIDER="gigachat"                # gigachat | routerai, по умолчанию gigachat
GIGACHAT_CLIENT_ID="..."
GIGACHAT_CLIENT_SECRET="..."
GIGACHAT_SCOPE="GIGACHAT_API_PERS"
GIGACHAT_MODEL="GigaChat"
GIGACHAT_BASE_URL="https://api.giga.chat"
GIGACHAT_OAUTH_URL="https://ngw.devices.sberbank.ru:9443/api/v2/oauth"
# NODE_EXTRA_CA_CERTS="./certs/russian_trusted_root_ca.pem"  # Russian Trusted Root CA
ROUTERAI_API_KEY="..."
ROUTERAI_MODEL="openai/gpt-4o-mini"
ROUTERAI_BASE_URL="https://routerai.ru/api/v1"
```

## 6. CI/CD

- **GitHub Actions:** Линтер (`eslint`), проверка типов (`tsc --noEmit`), тесты (если есть).
- **Деплой:** Vercel. При пуше в `dev` — Preview Deployment. При мерже в `main` — Production Deployment.
