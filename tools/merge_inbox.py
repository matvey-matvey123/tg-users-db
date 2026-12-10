#!/usr/bin/env python3
"""Merge JSON files from data/inbox/ into data/users.json.

Supported inbox formats:
- {"users": [ ... ]}
- [ ... ] (array of user objects)
- a single user object

Usage:
  python tools/merge_inbox.py
  python tools/merge_inbox.py --db data/users.json --inbox data/inbox --archive data/inbox/processed
"""

from __future__ import annotations

import argparse
import json
import shutil
from datetime import datetime, timezone
from pathlib import Path


def clean(value):
    return " ".join(str(value or "").split()).strip()


def normalize_phone(value):
    v = clean(value)
    if v.startswith("00"):
        v = "+" + v[2:]
    digits = "".join(ch for ch in v if ch.isdigit())
    if not digits:
        return ""
    if v.startswith("+"):
        return "+" + digits
    if len(digits) == 11 and digits.startswith("8"):
        return "+7" + digits[1:]
    if len(digits) == 10:
        return "+7" + digits
    return "+" + digits


def load_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def extract_users(data):
    if isinstance(data, dict) and isinstance(data.get("users"), list):
        return data["users"]
    if isinstance(data, list):
        return data
    if isinstance(data, dict) and (data.get("id") is not None or data.get("username") or data.get("name") or data.get("phone")):
        return [data]
    return []


def normalize_user(raw):
    if not isinstance(raw, dict):
        return None
    user = {}
    uid = raw.get("id")
    if uid is not None and uid != "":
        try:
            uid_num = int(uid)
            if uid_num > 0:
                user["id"] = uid_num
        except Exception:
            uid_str = clean(uid)
            if uid_str:
                user["id"] = uid_str

    username = clean(raw.get("username")).lstrip("@")
    if username:
        user["username"] = username

    name = clean(raw.get("name"))
    if not name:
        first = clean(raw.get("first_name"))
        last = clean(raw.get("last_name"))
        name = " ".join([p for p in [first, last] if p])
    if name:
        user["name"] = name

    phone = normalize_phone(raw.get("phone") or raw.get("phone_number"))
    if phone:
        user["phone"] = phone

    for key in ("saved_as", "first_seen", "last_seen", "bio", "notes"):
        val = raw.get(key)
        if isinstance(val, str) and clean(val):
            user[key] = clean(val)

    for key in ("tags", "links"):
        val = raw.get(key)
        if isinstance(val, list):
            items = [clean(x) for x in val if clean(x)]
            if items:
                # dedupe preserving order
                seen = set()
                out = []
                for item in items:
                    k = item.lower()
                    if k in seen:
                        continue
                    seen.add(k)
                    out.append(item)
                user[key] = out

    for key in ("usernames", "names"):
        val = raw.get(key)
        if isinstance(val, list):
            rows = []
            for item in val:
                if isinstance(item, dict):
                    value = clean(item.get("value"))
                    period = clean(item.get("period"))
                    if value or period:
                        rows.append({"value": value, "period": period})
                elif isinstance(item, str) and clean(item):
                    rows.append({"value": clean(item), "period": ""})
            if rows:
                user[key] = rows

    if not any(user.get(k) for k in ("id", "username", "name", "phone")):
        return None
    return user


def key_for(user):
    uid = user.get("id")
    if uid is not None and uid != "":
        return ("id", str(uid))
    phone = normalize_phone(user.get("phone"))
    if phone:
        return ("phone", phone)
    username = clean(user.get("username")).lower().lstrip("@")
    if username:
        return ("username", username)
    name = clean(user.get("name")).lower()
    if name:
        return ("name", name)
    return None


def merge_user(old, new):
    changed = False
    for field in ("username", "name", "phone", "saved_as", "first_seen", "last_seen", "bio", "notes"):
        new_val = new.get(field)
        old_val = old.get(field)
        if not new_val:
            continue
        if not old_val:
            old[field] = new_val
            changed = True
            continue
        # Prefer non-empty, but keep saved_as/name manual values stable.
        if field == "name" and old.get("saved_as"):
            continue
        if field in ("last_seen", "first_seen"):
            # Keep latest/earliest when ISO-like.
            if field == "last_seen" and str(new_val) > str(old_val):
                old[field] = new_val
                changed = True
            if field == "first_seen" and str(new_val) < str(old_val):
                old[field] = new_val
                changed = True
            continue
        if old_val != new_val and field in ("username", "phone", "bio"):
            old[field] = new_val
            changed = True

    for field in ("tags", "links"):
        if not new.get(field):
            continue
        existing = list(old.get(field) or [])
        seen = {str(x).lower() for x in existing}
        for item in new[field]:
            k = str(item).lower()
            if k not in seen:
                existing.append(item)
                seen.add(k)
                changed = True
        if existing:
            old[field] = existing

    for field in ("usernames", "names"):
        if not new.get(field):
            continue
        existing = list(old.get(field) or [])
        seen = {(clean(x.get("value")).lower(), clean(x.get("period")).lower()) for x in existing if isinstance(x, dict)}
        for item in new[field]:
            k = (clean(item.get("value")).lower(), clean(item.get("period")).lower())
            if k not in seen and (k[0] or k[1]):
                existing.append(item)
                seen.add(k)
                changed = True
        if existing:
            old[field] = existing

    # Fill missing id if we matched by phone/username/name.
    if old.get("id") is None and new.get("id") is not None:
        old["id"] = new["id"]
        changed = True

    return changed


def sort_users(users):
    def key(u):
        name = clean(u.get("name") or u.get("username") or "").lower()
        uid = u.get("id")
        try:
            uidn = int(uid)
        except Exception:
            uidn = 10**18
        return (name, uidn)
    users.sort(key=key)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--db", default="data/users.json", help="Path to main database JSON")
    ap.add_argument("--inbox", default="data/inbox", help="Folder with incoming JSON files")
    ap.add_argument("--archive", default="data/inbox/processed", help="Where to move processed inbox files")
    ap.add_argument("--dry-run", action="store_true", help="Show changes without writing")
    args = ap.parse_args()

    db_path = Path(args.db)
    inbox = Path(args.inbox)
    archive = Path(args.archive)

    if db_path.exists():
        db = load_json(db_path)
    else:
        db = {"users": []}
    users = db.get("users") if isinstance(db, dict) else None
    if not isinstance(users, list):
        users = []

    # normalize existing
    normalized = []
    for raw in users:
        u = normalize_user(raw)
        if u:
            normalized.append(u)
    users = normalized

    index = {}
    for i, u in enumerate(users):
        k = key_for(u)
        if k and k not in index:
            index[k] = i

    inbox_files = sorted([p for p in inbox.glob("*.json") if p.is_file()]) if inbox.exists() else []
    added = 0
    updated = 0
    skipped_files = 0

    for path in inbox_files:
        try:
            data = load_json(path)
        except Exception as e:
            print(f"[skip] {path.name}: invalid JSON ({e})")
            skipped_files += 1
            continue
        incoming = extract_users(data)
        if not incoming:
            print(f"[skip] {path.name}: no user records found")
            skipped_files += 1
            continue

        file_added = 0
        file_updated = 0
        for raw in incoming:
            u = normalize_user(raw)
            if not u:
                continue
            k = key_for(u)
            if k and k in index:
                if merge_user(users[index[k]], u):
                    file_updated += 1
            else:
                users.append(u)
                if k:
                    index[k] = len(users) - 1
                file_added += 1
        added += file_added
        updated += file_updated
        print(f"[ok] {path.name}: +{file_added} / updated {file_updated}")

        if not args.dry_run:
            archive.mkdir(parents=True, exist_ok=True)
            stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
            target = archive / f"{stamp}__{path.name}"
            shutil.move(str(path), str(target))

    sort_users(users)
    out = {"users": users}

    if args.dry_run:
        print(f"Dry run: total {len(users)} users (added {added}, updated {updated}, skipped files {skipped_files})")
        return

    db_path.parent.mkdir(parents=True, exist_ok=True)
    db_path.write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Done: total {len(users)} users (added {added}, updated {updated}, skipped files {skipped_files})")


if __name__ == "__main__":
    main()
