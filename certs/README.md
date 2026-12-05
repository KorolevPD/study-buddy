# Сертификаты для GigaChat

GigaChat (Сбер) использует цепочку сертификатов с российским корневым
сертификатом (Russian Trusted Root CA). В стандартном хранилище Node.js его нет,
поэтому без дополнительной настройки запросы к `ngw.devices.sberbank.ru:9443`
и `api.giga.chat` падают с ошибкой TLS:

```
fetch failed | cause: SELF_SIGNED_CERT_IN_CHAIN
```

В приложении это превращается в сообщение «ИИ-помощник временно недоступен».

## Скачать сертификат

Официальная страница: <https://www.gosuslugi.ru/crt>.

Файл нужно положить сюда:

```
certs/russian_trusted_root_ca.pem
```

Прямая ссылка (может меняться):

```bash
curl -fsSL -o certs/russian_trusted_root_ca.pem \
  https://gu-st.ru/content/lending/russian_trusted_root_ca_pem.crt
```

Расширение `*.pem` в `.gitignore`, поэтому сертификат нужно скачать на каждой
машине. В репозиторий он не попадает.

## Локальный запуск (`next dev`)

Node читает `NODE_EXTRA_CA_CERTS` **только при старте процесса**, поэтому
переменную нельзя положить в `.env.local` — её нужно задать в оболочке до
запуска.

Git Bash:

```bash
export NODE_EXTRA_CA_CERTS="$(pwd)/certs/russian_trusted_root_ca.pem"
cd src/apps/web && npm run dev
```

PowerShell:

```powershell
$env:NODE_EXTRA_CA_CERTS = "C:\Dev\hackathon\certs\russian_trusted_root_ca.pem"
cd src\apps\web; npm run dev
```

## Docker Compose

`docker-compose.yml` монтирует `./certs` в контейнер как `/app/certs:ro` и задаёт
`NODE_EXTRA_CA_CERTS=/app/certs/russian_trusted_root_ca.pem`. Достаточно, чтобы
файл существовал на хосте, и выполнить:

```bash
docker compose up -d --build
```

## Проверка TLS без ключей

Команда должна вернуть HTTP-статус (например, 415), а не ошибку `fetch failed`:

```bash
NODE_EXTRA_CA_CERTS="$(pwd)/certs/russian_trusted_root_ca.pem" node -e "
  fetch('https://ngw.devices.sberbank.ru:9443/api/v2/oauth', { method: 'POST' })
    .then(r => console.log('HTTP', r.status))
    .catch(e => console.log('ERR', e.cause?.code ?? e.message))
"
```

## Альтернатива

Если сертификат получить нельзя, переключитесь на RouterAI с обычным публичным
CA: `AI_PROVIDER="routerai"` и `ROUTERAI_API_KEY`.
