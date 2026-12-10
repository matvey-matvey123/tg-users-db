# Inbox для авто-импорта

Положите сюда JSON-файл с пользователями — GitHub Actions автоматически
объединит его с `data/users.json` и перенесёт исходник в `processed/`.

Поддерживаемые форматы:

```json
{ "users": [ { "id": 123, "username": "name", "name": "Имя" } ] }
```

```json
[ { "id": 123, "username": "name" } ]
```

После пуша в `main` workflow `Update TG Users DB` сам обновит базу.
