# TG Users DB

Статическая база Telegram на GitHub Pages: поиск по имени, username, ID или телефону. В базе есть пользователи, публичные каналы и боты.

**Сайт:** https://matvey-matvey123.github.io/tg-users-db/

Сейчас в базе **6 411 записей** (пользователи, публичные каналы и боты).

## Что внутри

- `index.html` — поиск и просмотр карточек (по 240 записей с кнопкой «Показать ещё»).
- `admin.html` — генератор JSON-записи для ручного добавления.
- `data/users.json` — сама база (массив `users`).
- `data/sources.md` — откуда взялись данные и что специально не импортировалось.
- `data/inbox/` — папка для автоматического импорта новых JSON-файлов.
- `tools/merge_inbox.py` — объединяет inbox с базой (дедуп по id/телефону/username).
- `tools/convert_tg_export.py` — конвертирует экспорт контактов Telegram Desktop.
- `tools/tg_pull.py` — подтягивает контакты из Telegram через API (Telethon).
- `.github/workflows/update-db.yml` — авто-обновление базы.

## Откуда данные

- Исходные записи из этого репозитория (контакты, телефоны, история имён/username).
- Официальные публичные аккаунты Telegram (Durov, Telegram, BotFather, TelegramTips, Premium, SpamBot, Username Bot).
- Публичный датасет [amirfabo/telegram-usernames-database](https://github.com/amirfabo/telegram-usernames-database) (MIT): из него добавлены **боты** и **публичные каналы/супергруппы**, у которых название совпадает с username. Обычные пользовательские профили из этого датасета (20 тыс. имён + ID) специально **не** импортировались, чтобы не собирать личные данные пачками.

Подробности и фильтры — в `data/sources.md`. Телефоны из сторонних датасетов не добавлялись: все телефоны в базе — из исходных записей репозитория.

## Как база пополняется сама

Есть workflow **Update TG Users DB** (`.github/workflows/update-db.yml`):

1. **Через inbox (без паролей и API):** положите JSON в `data/inbox/`, сделайте push — Action объединит записи с `data/users.json`, уберёт дубли и перенесёт обработанный файл в `data/inbox/processed/`.
2. **По расписанию:** запускается каждый день (06:00 UTC) и проверяет inbox.
3. **Вручную:** вкладка *Actions → Update TG Users DB → Run workflow*.
4. **Опционально из Telegram API:** если добавить секреты репозитория `TG_API_ID`, `TG_API_HASH`, `TG_SESSION_B64` (base64 от файла сессии Telethon), workflow сможет подтянуть контакты через `tg_pull.py`.

## Формат записи

```json
{
  "id": 123456789,
  "username": "username",
  "name": "Имя Фамилия",
  "saved_as": "Как сохранено в контактах",
  "phone": "+79991234567",
  "first_seen": "2025-01-10",
  "last_seen": "2026-12-10",
  "bio": "О себе",
  "tags": ["контакт", "работа"],
  "links": ["https://t.me/username"],
  "notes": "Заметка",
  "usernames": [{ "value": "old_username", "period": "2024-2025" }],
  "names": [{ "value": "Старое Имя", "period": "2023-2024" }]
}
```

Нужны только те поля, которые есть. Обязательного поля нет, но полезно иметь хотя бы `id`, `username`, `name` или `phone`.

## Ручное добавление

1. Откройте `admin.html` на сайте.
2. Заполните поля и нажмите «Сгенерировать JSON».
3. Скопируйте объект в массив `users` в `data/users.json` и закоммитьте.

## Импорт из экспорта Telegram Desktop

1. В Telegram Desktop: *Настройки → Продвинутые настройки → Экспорт данных Telegram*.
2. Экспортируйте контакты (JSON или HTML).
3. Конвертируйте:

```bash
python tools/convert_tg_export.py contacts.json --output data/users.json
```

Полезные флаги:
- `--merge-existing data/users.json` — объединить с существующей базой;
- `--no-phone` — не записывать телефоны;
- `--no-bio` — не записывать био;
- `--tag "контакт"` — добавить тег.

## Подтянуть контакты из своего Telegram

Скрипт использует официальный Telegram API через Telethon.

```bash
pip install -r tools/requirements.txt
python tools/tg_pull.py --api-id 123456 --api-hash abcdef...
```

`api_id` и `api_hash` берутся на https://my.telegram.org (API development tools).
При первом запуске Telegram попросит код подтверждения. Файл сессии (`*.session`) в git не коммитится.

## Локальный запуск

```bash
python -m http.server 8080
# открыть http://localhost:8080/
```

## Примечание

База хранится как обычный JSON в репозитории. Это удобно для маленькой/личной базы и GitHub Pages, но не подходит для больших объёмов или чувствительных данных — репозиторий публичный, всё содержимое `data/users.json` видно всем.
