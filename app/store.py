"""Archivio locale delle sbobine (una cartella per sessione)."""

from __future__ import annotations

import json
import os
import re
import shutil
import threading
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any

from . import paths
from .organization import (
    normalize_color,
    normalize_group_ids,
    normalize_listen_status,
    normalize_speaker_colors,
    normalize_speaker_names,
)

ID_RE = re.compile(r"^[0-9a-fA-F-]{8,64}$")
MAX_TAGS = 12
MAX_TAG_LEN = 30
MAX_SUBJECT_LEN = 80

ITALIAN_MONTHS = [
    "gennaio",
    "febbraio",
    "marzo",
    "aprile",
    "maggio",
    "giugno",
    "luglio",
    "agosto",
    "settembre",
    "ottobre",
    "novembre",
    "dicembre",
]


def new_id() -> str:
    return str(uuid.uuid4())


def valid_id(sid: str) -> bool:
    return bool(sid) and bool(ID_RE.fullmatch(sid))


def now_iso() -> str:
    return datetime.now().astimezone().isoformat(timespec="seconds")


def default_title(kind: str = "file", filename: str | None = None, when: datetime | None = None) -> str:
    when = when or datetime.now()
    if kind == "file" and filename:
        stem = Path(filename).stem
        stem = re.sub(r"[_]+", " ", stem)
        stem = re.sub(r"\s+", " ", stem).strip()
        if stem:
            return stem[:150]
    label = "Registrazione" if kind == "live" else "Sbobina"
    return f"{label} del {when.day} {ITALIAN_MONTHS[when.month - 1]} {when.year}, {when:%H:%M}"


def normalize_subject(value: Any) -> str:
    """Materia/argomento libero a riga singola (anche vuoto per rimuoverla)."""
    if value is None:
        return ""
    if not isinstance(value, (str, int, float)):
        raise ValueError("La materia deve essere un testo")
    text = re.sub(r"\s+", " ", str(value)).strip()
    if len(text) > MAX_SUBJECT_LEN:
        raise ValueError(f"La materia è troppo lunga (massimo {MAX_SUBJECT_LEN} caratteri)")
    return text


def normalize_tags(value: Any) -> list[str]:
    """Lista di tag pulita: senza duplicati, senza '#' iniziale, al massimo 12."""
    if value is None:
        return []
    if isinstance(value, str):
        items: list[Any] = re.split(r"[,;\n]", value)
    elif isinstance(value, (list, tuple)):
        items = list(value)
    else:
        raise ValueError("I tag devono essere una lista di testi")
    out: list[str] = []
    seen: set[str] = set()
    for item in items:
        if not isinstance(item, (str, int, float)):
            raise ValueError("Ogni tag deve essere un testo")
        tag = re.sub(r"\s+", " ", str(item)).strip().lstrip("#").strip()
        if not tag:
            continue
        if len(tag) > MAX_TAG_LEN:
            raise ValueError(f"Ogni tag può avere al massimo {MAX_TAG_LEN} caratteri")
        key = tag.casefold()
        if key in seen:
            continue
        seen.add(key)
        out.append(tag)
        if len(out) > MAX_TAGS:
            raise ValueError(f"Massimo {MAX_TAGS} tag per sbobina")
    return out


def _atomic_write(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + f".{os.getpid()}.{threading.get_ident()}.tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    os.replace(tmp, path)


class SessionStore:
    """Operazioni thread-safe sulle sessioni salvate in data_dir/sessions."""

    def __init__(self) -> None:
        self._lock = threading.RLock()

    # -- percorsi ---------------------------------------------------------
    def root(self) -> Path:
        return paths.sessions_dir()

    def session_dir(self, sid: str) -> Path:
        if not valid_id(sid):
            raise ValueError("Identificativo sessione non valido")
        return self.root() / sid

    def audio_path(self, sid: str) -> Path:
        return self.session_dir(sid) / "audio.wav"

    def ensure_dir(self, sid: str) -> Path:
        d = self.session_dir(sid)
        d.mkdir(parents=True, exist_ok=True)
        return d

    # -- CRUD ------------------------------------------------------------
    def save(self, session: dict) -> None:
        sid = session.get("id")
        if not valid_id(sid):
            raise ValueError("Sessione senza id valido")
        with self._lock:
            _atomic_write(self.session_dir(sid) / "session.json", session)

    def get(self, sid: str) -> dict | None:
        try:
            path = self.session_dir(sid) / "session.json"
        except ValueError:
            return None
        try:
            with self._lock:
                return json.loads(path.read_text(encoding="utf-8"))
        except FileNotFoundError:
            return None
        except (OSError, json.JSONDecodeError):
            return None

    def update_title(self, sid: str, title: str) -> dict | None:
        title = (title or "").strip()
        if not title:
            raise ValueError("Il titolo non può essere vuoto")
        if len(title) > 200:
            raise ValueError("Il titolo è troppo lungo (massimo 200 caratteri)")
        with self._lock:
            session = self.get(sid)
            if session is None:
                return None
            session["title"] = title
            session["updated_at"] = now_iso()
            self.save(session)
            return session

    def update_details(self, sid: str, changes: dict) -> dict | None:
        """Aggiorna i metadati organizzativi in un'unica scrittura atomica."""
        allowed = {
            "title", "subject", "tags", "color", "listen_status",
            "group_ids", "speaker_names", "speaker_colors",
        }
        unknown = set(changes or {}) - allowed
        if unknown:
            raise ValueError(f"Campo non riconosciuto: {', '.join(sorted(unknown))}")
        if not changes:
            raise ValueError("Nessun campo da aggiornare")
        updates: dict[str, Any] = {}
        if "title" in changes:
            title = str(changes.get("title") or "").strip()
            if not title:
                raise ValueError("Il titolo non può essere vuoto")
            if len(title) > 200:
                raise ValueError("Il titolo è troppo lungo (massimo 200 caratteri)")
            updates["title"] = title
        if "subject" in changes:
            updates["subject"] = normalize_subject(changes.get("subject"))
        if "tags" in changes:
            updates["tags"] = normalize_tags(changes.get("tags"))
        if "color" in changes:
            updates["color"] = normalize_color(changes.get("color"))
        if "listen_status" in changes:
            updates["listen_status"] = normalize_listen_status(changes.get("listen_status"))
        if "group_ids" in changes:
            updates["group_ids"] = normalize_group_ids(changes.get("group_ids"))
        if "speaker_names" in changes:
            updates["speaker_names"] = normalize_speaker_names(changes.get("speaker_names"))
        if "speaker_colors" in changes:
            updates["speaker_colors"] = normalize_speaker_colors(changes.get("speaker_colors"))
        with self._lock:
            session = self.get(sid)
            if session is None:
                return None
            session.update(updates)
            session["updated_at"] = now_iso()
            self.save(session)
            return session

    def delete(self, sid: str) -> bool:
        try:
            d = self.session_dir(sid)
        except ValueError:
            return False
        root = self.root().resolve()
        try:
            resolved = d.resolve()
        except OSError:
            return False
        if resolved.parent != root:
            return False
        if not d.exists():
            return False
        with self._lock:
            shutil.rmtree(d, ignore_errors=True)
        return True

    # -- elenchi ---------------------------------------------------------
    def summary(self, session: dict) -> dict:
        sid = session.get("id")
        segments = session.get("segments") or []
        words = session.get("word_count")
        if words is None:
            words = sum(len(s.get("words") or []) for s in segments)
        excerpt = " ".join((s.get("text") or "").strip() for s in segments[:2]).strip()
        source = session.get("source") or {}
        size = 0
        try:
            if sid and valid_id(sid):
                audio = self.session_dir(sid) / "audio.wav"
                if audio.exists():
                    size = audio.stat().st_size
        except OSError:
            pass
        return {
            "id": sid,
            "title": session.get("title") or "Senza titolo",
            "created_at": session.get("created_at"),
            "duration": session.get("duration", 0.0),
            "language": session.get("language") or "",
            "language_probability": session.get("language_probability"),
            "model": session.get("model"),
            "source_kind": source.get("kind", "file"),
            "source_name": source.get("name") or "",
            "segment_count": len(segments),
            "word_count": words,
            "excerpt": excerpt[:220],
            "size_bytes": size,
            "subject": session.get("subject") or "",
            "tags": list(session.get("tags") or []),
            "color": session.get("color") or "",
            "listen_status": session.get("listen_status") or "to_listen",
            "group_ids": list(session.get("group_ids") or []),
            "unclear_count": sum(
                1 for p in (session.get("unclear_points") or [])
                if isinstance(p, dict) and not p.get("resolved")
            ),
        }

    def list_summaries(self) -> list[dict]:
        out: list[dict] = []
        with self._lock:
            try:
                dirs = [p for p in self.root().iterdir() if p.is_dir() and valid_id(p.name)]
            except OSError:
                return []
            for d in dirs:
                try:
                    raw = (d / "session.json").read_text(encoding="utf-8")
                    session = json.loads(raw)
                    if isinstance(session, dict) and session.get("id"):
                        out.append(self.summary(session))
                except (OSError, json.JSONDecodeError):
                    continue
        out.sort(key=lambda s: s.get("created_at") or "", reverse=True)
        return out

    def stats(self) -> dict:
        summaries = self.list_summaries()
        return {
            "count": len(summaries),
            "total_duration": sum(float(s.get("duration") or 0) for s in summaries),
            "total_bytes": sum(int(s.get("size_bytes") or 0) for s in summaries),
            "data_dir": str(paths.data_dir()),
        }

    # -- manutenzione ----------------------------------------------------
    def cleanup_partial(self) -> int:
        """Elimina cartelle senza session.json (es. trascrizioni interrotte)."""
        removed = 0
        try:
            dirs = [p for p in self.root().iterdir() if p.is_dir()]
        except OSError:
            return 0
        for d in dirs:
            if not valid_id(d.name):
                continue
            if not (d / "session.json").exists():
                shutil.rmtree(d, ignore_errors=True)
                removed += 1
        return removed

    def cleanup_tmp(self) -> None:
        try:
            for p in paths.tmp_dir().iterdir():
                try:
                    if p.is_dir():
                        shutil.rmtree(p, ignore_errors=True)
                    else:
                        p.unlink(missing_ok=True)
                except OSError:
                    pass
        except OSError:
            pass
