"""Organizzazione locale della libreria: colori, stato, interlocutori e gruppi.

Tutti i dati stanno in file JSON nella cartella dati dell'app: nessun servizio
esterno. I colori sono esadecimali (#rrggbb); un valore vuoto/None li toglie.
"""
from __future__ import annotations

import json
import os
import re
import threading
import uuid
from pathlib import Path
from typing import Any

from . import paths

HEX_RE = re.compile(r"^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$")
GROUP_ID_RE = re.compile(r"^g-[0-9a-f]{10}$")
LISTEN_STATUSES = ("to_listen", "listened")
LISTEN_STATUS_LABELS = {"to_listen": "Da ascoltare", "listened": "Ascoltato"}
GROUP_PALETTE = ["#c49a25", "#3f7d63", "#4b6cb7", "#a95b8b", "#b9693a", "#6c6a9c", "#3d8b9d", "#7e7a62"]
MAX_GROUP_NAME = 60
MAX_GROUP_ID_COUNT = 20
MAX_SPEAKER_NAME = 50
MAX_SPEAKER_COUNT = 64


def normalize_color(value: Any, *, field: str = "colore") -> str:
    if value is None:
        return ""
    if not isinstance(value, str):
        raise ValueError(f"Il {field} deve essere un codice esadecimale (#rrggbb)")
    s = value.strip()
    if not s:
        return ""
    if not HEX_RE.fullmatch(s):
        raise ValueError(f"Il {field} deve essere un codice esadecimale valido (#rrggbb)")
    if len(s) == 4:
        s = "#" + "".join(c * 2 for c in s[1:])
    return s.lower()


def normalize_listen_status(value: Any) -> str:
    if value is None:
        return "to_listen"
    if not isinstance(value, str):
        raise ValueError("Lo stato di ascolto non è valido")
    s = value.strip().lower()
    if not s:
        return "to_listen"
    if s not in LISTEN_STATUSES:
        raise ValueError("Lo stato di ascolto deve essere «to_listen» o «listened»")
    return s


def _speaker_key(key: Any) -> str:
    if isinstance(key, bool):
        raise ValueError("Chiave interlocutore non valida")
    try:
        n = int(key)
    except (TypeError, ValueError) as exc:
        raise ValueError("Chiave interlocutore non valida") from exc
    if n < 0 or n >= MAX_SPEAKER_COUNT:
        raise ValueError("Numero interlocutore fuori intervallo")
    return str(n)


def normalize_speaker_names(value: Any) -> dict[str, str]:
    """Nome personalizzato per ogni numero di interlocutore (vuoto = predefinito)."""
    if value is None:
        return {}
    if not isinstance(value, dict):
        raise ValueError("I nomi degli interlocutori devono essere una mappa")
    out: dict[str, str] = {}
    for k, v in value.items():
        if v is None:
            continue
        if not isinstance(v, (str, int, float)):
            raise ValueError("Il nome di un interlocutore deve essere un testo")
        name = re.sub(r"\s+", " ", str(v)).strip()
        if not name:
            continue
        if len(name) > MAX_SPEAKER_NAME:
            raise ValueError(f"Il nome di un interlocutore è troppo lungo (massimo {MAX_SPEAKER_NAME})")
        out[_speaker_key(k)] = name
    return dict(sorted(out.items(), key=lambda kv: int(kv[0])))


def normalize_speaker_colors(value: Any) -> dict[str, str]:
    if value is None:
        return {}
    if not isinstance(value, dict):
        raise ValueError("I colori degli interlocutori devono essere una mappa")
    out: dict[str, str] = {}
    for k, v in value.items():
        key = _speaker_key(k)
        color = normalize_color(v, field="colore dell'interlocutore")
        if color:
            out[key] = color
    return dict(sorted(out.items(), key=lambda kv: int(kv[0])))


def normalize_group_ids(value: Any) -> list[str]:
    if value is None:
        return []
    if isinstance(value, str):
        items: list[Any] = [x.strip() for x in value.split(",") if x.strip()]
    elif isinstance(value, (list, tuple)):
        items = list(value)
    else:
        raise ValueError("I gruppi devono essere una lista")
    out: list[str] = []
    seen: set[str] = set()
    for item in items:
        if not isinstance(item, str) or not GROUP_ID_RE.fullmatch(item):
            raise ValueError("Identificativo gruppo non valido")
        if item in seen:
            continue
        seen.add(item)
        out.append(item)
    if len(out) > MAX_GROUP_ID_COUNT:
        raise ValueError(f"Al massimo {MAX_GROUP_ID_COUNT} gruppi per sbobina")
    return out


def validate_group_name(value: Any) -> str:
    if value is None:
        raise ValueError("Il nome del gruppo non può essere vuoto")
    if not isinstance(value, (str, int, float)):
        raise ValueError("Il nome del gruppo deve essere un testo")
    name = re.sub(r"\s+", " ", str(value)).strip()
    if not name:
        raise ValueError("Il nome del gruppo non può essere vuoto")
    if len(name) > MAX_GROUP_NAME:
        raise ValueError(f"Il nome del gruppo è troppo lungo (massimo {MAX_GROUP_NAME} caratteri)")
    return name


class GroupStore:
    """Gruppi denominati (con colore) salvati in data_dir/groups.json."""

    def __init__(self) -> None:
        self._lock = threading.RLock()

    def _path(self) -> Path:
        return paths.data_dir() / "groups.json"

    def _load(self) -> list[dict]:
        try:
            raw = json.loads(self._path().read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return []
        if isinstance(raw, dict):
            items = raw.get("groups")
        else:
            items = raw
        if not isinstance(items, list):
            return []
        out = []
        for g in items:
            if isinstance(g, dict) and isinstance(g.get("id"), str) and g.get("name"):
                out.append(g)
        return out

    def _save(self, groups: list[dict]) -> None:
        path = self._path()
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(path.suffix + f".{os.getpid()}.{threading.get_ident()}.tmp")
        tmp.write_text(json.dumps({"version": 1, "groups": groups}, ensure_ascii=False), encoding="utf-8")
        os.replace(tmp, path)

    def list(self) -> list[dict]:
        with self._lock:
            return sorted(
                [dict(g) for g in self._load()],
                key=lambda g: str(g.get("name") or "").casefold(),
            )

    def get(self, gid: str) -> dict | None:
        with self._lock:
            for g in self._load():
                if g.get("id") == gid:
                    return dict(g)
        return None

    def create(self, name: Any, color: Any = None) -> dict:
        clean_name = validate_group_name(name)
        clean_color = normalize_color(color, field="colore del gruppo") or GROUP_PALETTE[0]
        with self._lock:
            groups = self._load()
            if any(str(g.get("name") or "").casefold() == clean_name.casefold() for g in groups):
                raise ValueError("Esiste già un gruppo con questo nome")
            gid = "g-" + uuid.uuid4().hex[:10]
            group = {"id": gid, "name": clean_name, "color": clean_color}
            groups.append(group)
            self._save(groups)
            return dict(group)

    def update(self, gid: str, changes: dict) -> dict | None:
        allowed = {"name", "color"}
        unknown = set(changes or {}) - allowed
        if unknown:
            raise ValueError(f"Campo gruppo non riconosciuto: {', '.join(sorted(unknown))}")
        with self._lock:
            groups = self._load()
            target = next((g for g in groups if g.get("id") == gid), None)
            if target is None:
                return None
            if "name" in changes:
                name = validate_group_name(changes.get("name"))
                if any(g is not target and str(g.get("name") or "").casefold() == name.casefold() for g in groups):
                    raise ValueError("Esiste già un gruppo con questo nome")
                target["name"] = name
            if "color" in changes:
                target["color"] = normalize_color(changes.get("color"), field="colore del gruppo") or GROUP_PALETTE[0]
            self._save(groups)
            return dict(target)

    def delete(self, gid: str) -> bool:
        with self._lock:
            groups = self._load()
            kept = [g for g in groups if g.get("id") != gid]
            if len(kept) == len(groups):
                return False
            self._save(kept)
            return True
