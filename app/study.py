"""Piano di ripasso locale: data obiettivo e attività dilazionate nel tempo.

Dati in ``study_plan.json`` (categoria dati dell'app): ``exam_date`` e
``done``. Le attività sono ricalcolate in modo deterministico dalla data
dell'esame e dall'elenco delle sbobine, sempre offline.
"""
from __future__ import annotations

import json
import math
import os
import re
import threading
from datetime import date, timedelta
from pathlib import Path

from . import paths
from .store import now_iso


class StudyError(ValueError):
    pass


def _parse_date(value) -> date:
    if isinstance(value, date) and not isinstance(value, bool):
        return value
    try:
        return date.fromisoformat(str(value))
    except (TypeError, ValueError) as exc:
        raise StudyError("Data obiettivo non valida: usa il formato AAAA-MM-GG") from exc


# (chiave, titolo, istruzione)
_ROUNDS = [
    ("r1", "Primo ripasso", "Leggi i Punti chiave, controlla i punti «?» aperti e riascolta le frasi importanti."),
    ("r2", "Ripasso attivo", "Rispondi alle Domande suggerite senza guardare la soluzione, poi verifica nella trascrizione."),
    ("r3", "Ripasso finale", "Rivedi Punti chiave, domande suggerite e frasi con «?»; prova a spiegare l’argomento ad alta voce."),
]


def _rounds_for(days: int) -> int:
    if days >= 14:
        return 3
    if days >= 5:
        return 2
    return 1


def build_plan(sessions: list[dict], exam_date: str | None, done: dict | None, today: date | None = None) -> dict:
    today = today or date.today()
    done = done or {}
    if not exam_date:
        return {"exam_date": None, "today": today.isoformat(), "days_left": None, "tasks": [],
                "progress": {"done": 0, "total": 0}, "expired": False}
    exam = _parse_date(exam_date)
    days = (exam - today).days
    ordered = sorted(sessions or [], key=lambda s: (s.get("created_at") or "", s.get("id") or ""))
    n = len(ordered)
    if days < 0:
        return {"exam_date": exam.isoformat(), "today": today.isoformat(), "days_left": days, "tasks": [],
                "progress": {"done": 0, "total": 0}, "expired": True}
    if not n:
        return {"exam_date": exam.isoformat(), "today": today.isoformat(), "days_left": days, "tasks": [],
                "progress": {"done": 0, "total": 0}, "expired": False}

    count = _rounds_for(days)
    rounds = _ROUNDS[:count]
    if count == 3:
        ends = [max(0, round(days * 1 / 3)), max(0, round(days * 2 / 3)), max(0, days)]
    elif count == 2:
        ends = [max(0, round(days / 2)), max(0, days)]
    else:
        ends = [max(0, days)]

    tasks: list[dict] = []
    for r, (kind, title, detail) in enumerate(rounds):
        end = ends[r] if r < len(ends) else days
        for i, s in enumerate(ordered):
            offset = 0 if end <= 0 else min(end, max(0, math.ceil((i + 1) * end / n)))
            due = today + timedelta(days=offset)
            tid = f"review:{s.get('id')}:{kind}"
            finished = tid in done and bool(done.get(tid))
            tasks.append({
                "id": tid,
                "session_id": s.get("id"),
                "session_title": s.get("title") or "Senza titolo",
                "kind": kind,
                "title": title,
                "detail": detail,
                "due_date": due.isoformat(),
                "due_offset": offset,
                "done": finished,
                "done_at": done.get(tid) if finished else None,
                "estimated_minutes": max(5, round(float(s.get("duration") or 0) / 60.0 * 0.2)),
                "unclear_count": int(s.get("unclear_count") or 0),
                "subject": s.get("subject") or "",
            })
    tasks.sort(key=lambda t: (t["due_date"], t["kind"], t["session_title"]))
    total = len(tasks)
    done_count = sum(1 for t in tasks if t["done"])
    return {
        "exam_date": exam.isoformat(),
        "today": today.isoformat(),
        "days_left": days,
        "tasks": tasks,
        "progress": {"done": done_count, "total": total},
        "expired": False,
    }


class StudyStore:
    """Persistenza minima: data d'esame e attività completate."""

    def __init__(self) -> None:
        self._lock = threading.RLock()

    def _path(self) -> Path:
        return paths.data_dir() / "study_plan.json"

    def load(self) -> dict:
        try:
            raw = json.loads(self._path().read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            raw = {}
        if not isinstance(raw, dict):
            raw = {}
        d = raw.get("done")
        return {"exam_date": raw.get("exam_date") or None,
                "done": dict(d) if isinstance(d, dict) else {},
                "updated_at": raw.get("updated_at")}

    def save(self, data: dict) -> None:
        path = self._path()
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(path.suffix + f".{os.getpid()}.{threading.get_ident()}.tmp")
        tmp.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        os.replace(tmp, path)

    def set_exam_date(self, value) -> dict:
        with self._lock:
            data = self.load()
            if value in (None, ""):
                data["exam_date"] = None
                data["done"] = {}
                data["updated_at"] = now_iso()
                self.save(data)
                return data
            exam = _parse_date(value)
            if exam < date.today():
                raise StudyError("La data obiettivo è già passata: scegli una data futura.")
            iso = exam.isoformat()
            if iso != data.get("exam_date"):
                data["done"] = {}
            data["exam_date"] = iso
            data["updated_at"] = now_iso()
            self.save(data)
            return data

    def set_done(self, task_id: str, done: bool) -> dict:
        if not isinstance(task_id, str) or not task_id or len(task_id) > 260:
            raise StudyError("Attività non valida")
        if not isinstance(done, bool):
            raise StudyError("«done» deve essere true o false")
        with self._lock:
            data = self.load()
            d = data.setdefault("done", {})
            if done:
                d[task_id] = now_iso()
            else:
                d.pop(task_id, None)
            data["updated_at"] = now_iso()
            self.save(data)
            return data

    def plan(self, sessions: list[dict]) -> dict:
        data = self.load()
        return build_plan(sessions, data.get("exam_date"), data.get("done"))


def get_self_explanation(session: dict) -> dict | None:
    raw = session.get("self_explanation")
    if not isinstance(raw, dict) or not str(raw.get("text") or "").strip():
        return None
    return raw


def set_self_explanation(session: dict, text) -> dict:
    """Salva l'auto-spiegazione («tre parole») dello studente nella sessione."""
    if not isinstance(text, str):
        raise StudyError("La spiegazione deve essere un testo")
    clean = re.sub(r"\s+", " ", text).strip()
    if not clean:
        raise StudyError("Scrivi almeno qualche parola su cosa hai capito")
    if len(clean) > 2000:
        raise StudyError("La spiegazione è troppo lunga (massimo 2000 caratteri)")
    now = now_iso()
    old = session.get("self_explanation") if isinstance(session.get("self_explanation"), dict) else {}
    item = {"text": clean, "word_count": len(clean.split()),
            "created_at": old.get("created_at") or now, "updated_at": now}
    session["self_explanation"] = item
    session["updated_at"] = now
    return item
