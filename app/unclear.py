"""Punti poco chiari di una sbobina: il «tasto ?» e le domande da fare.

Sono salvati nella sessione (``unclear_points``): ogni voce ha un id stabile,
il segmento di partenza, il testo, una nota facoltativa e ``resolved``.
Tutto locale, nessuna dipendenza esterna.
"""
from __future__ import annotations

import uuid

from .store import now_iso

MAX_NOTE = 2000


class UnclearError(ValueError):
    pass


def _list(session: dict) -> list[dict]:
    raw = session.get("unclear_points")
    if not isinstance(raw, list):
        return []
    return [dict(x) for x in raw if isinstance(x, dict) and x.get("id")]


def get_points(session: dict) -> list[dict]:
    return _list(session)


def _clean_note(value) -> str:
    if value is None:
        return ""
    if not isinstance(value, str):
        raise UnclearError("La nota deve essere un testo")
    note = " ".join(value.split()).strip()
    if len(note) > MAX_NOTE:
        raise UnclearError(f"La nota è troppo lunga (massimo {MAX_NOTE} caratteri)")
    return note


def add_point(session: dict, segment, note="") -> dict:
    try:
        idx = int(segment)
    except (TypeError, ValueError) as exc:
        raise UnclearError("Segmento non valido") from exc
    segs = session.get("segments") or []
    if idx < 0 or idx >= len(segs):
        raise UnclearError("Frase non trovata")
    clean_note = _clean_note(note)
    points = _list(session)
    for p in points:
        if not p.get("resolved") and int(p.get("seg", -1)) == idx:
            # già segnato: aggiorno la nota se fornita
            if clean_note:
                p["note"] = clean_note
            session["unclear_points"] = points
            return p
    seg = segs[idx]
    point = {
        "id": "u-" + uuid.uuid4().hex[:10],
        "seg": idx,
        "start": round(float(seg.get("start") or 0), 2),
        "end": round(float(seg.get("end") or 0), 2),
        "text": str(seg.get("text") or "").strip(),
        "note": clean_note,
        "resolved": False,
        "created_at": now_iso(),
    }
    points.append(point)
    session["unclear_points"] = points
    session["updated_at"] = now_iso()
    return point


def update_point(session: dict, uid: str, changes: dict) -> dict | None:
    allowed = {"note", "resolved"}
    unknown = set(changes or {}) - allowed
    if unknown:
        raise UnclearError("Campo non riconosciuto: " + ", ".join(sorted(unknown)))
    points = _list(session)
    target = next((p for p in points if p.get("id") == uid), None)
    if target is None:
        return None
    if "note" in changes:
        target["note"] = _clean_note(changes.get("note"))
    if "resolved" in changes:
        if not isinstance(changes["resolved"], bool):
            raise UnclearError("«resolved» deve essere true o false")
        target["resolved"] = changes["resolved"]
    session["unclear_points"] = points
    session["updated_at"] = now_iso()
    return target


def delete_point(session: dict, uid: str) -> bool:
    points = _list(session)
    kept = [p for p in points if p.get("id") != uid]
    if len(kept) == len(points):
        return False
    session["unclear_points"] = kept
    session["updated_at"] = now_iso()
    return True


def count_open(session: dict) -> int:
    return sum(1 for p in _list(session) if not p.get("resolved"))
