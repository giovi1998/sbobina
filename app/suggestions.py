"""Domande suggerite: spunti locali legati a una frase precisa della lezione.

Nessun modello AI: si usano regole semplici su numeri, parole come
«sempre/tutti/mai», definizioni, confronti e sulle eventuali differenze già
trovate dal confronto automatico con la dispensa. Poche domande, da scegliere.
"""
from __future__ import annotations

import re

from . import insights

_NUM_RE = re.compile(r"\b\d+(?:[.,]\d+)?\b")
_UNIVERSAL_RE = re.compile(r"\b(sempre|tutti|tutte|nessuno|nessuna|nessun|mai)\b", re.IGNORECASE)
_DEFINITION_RE = re.compile(r"\b(si definisce|si chiama|significa|consiste|si tratta di)\b", re.IGNORECASE)
_COMPARE_RE = re.compile(r"\b(differenza|invece|rispetto a|mentre|confronto)\b", re.IGNORECASE)
_EXAMPLE_RE = re.compile(r"\b(per esempio|ad esempio|esempio)\b", re.IGNORECASE)

KIND_LABELS = {
    "contraddizione": "Contraddizione con la dispensa",
    "numero": "Caso limite",
    "universale": "Caso limite",
    "definizione": "Chiarimento",
    "confronto": "Collegamento",
    "esempio": "Chiarimento",
}


def _clock(seconds: float) -> str:
    total = max(0, int(round(float(seconds or 0))))
    return f"{total // 60:02d}:{total % 60:02d}"


def _short(text: str, n: int = 170) -> str:
    text = re.sub(r"\s+", " ", text or "").strip()
    if len(text) <= n:
        return text
    cut = text[: n - 1].rsplit(" ", 1)[0]
    return cut.rstrip(" ,;:") + "…"


def _seconds_from_clock(value: str) -> float | None:
    try:
        parts = [int(x) for x in str(value or "").split(":")]
    except ValueError:
        return None
    if len(parts) == 2:
        return float(parts[0] * 60 + parts[1])
    if len(parts) == 3:
        return float(parts[0] * 3600 + parts[1] * 60 + parts[2])
    return None


def _unit_importance(text: str) -> int:
    try:
        return sum(w for _label, w, rx in insights._COMPILED if rx.search(text))
    except Exception:
        return 0


def _units(session: dict) -> list[dict]:
    try:
        units = insights._sentence_units(session)
    except Exception:
        units = []
    if units:
        return units
    return [
        {"text": str(s.get("text") or "").strip(), "start": float(s.get("start") or 0),
         "end": float(s.get("end") or 0), "index": i, "segments": [i]}
        for i, s in enumerate(session.get("segments") or [])
        if str(s.get("text") or "").strip()
    ]


def curated_questions(session: dict, limit: int | None = None) -> list[dict]:
    """Domande curate (es. preparate con un modello) salvate nella sessione."""
    raw = session.get("study_questions")
    if not isinstance(raw, list):
        return []
    segs = session.get("segments") or []
    out: list[dict] = []
    seen: set[str] = set()
    for i, q in enumerate(raw):
        if isinstance(q, str):
            q = {"text": q}
        if not isinstance(q, dict):
            continue
        text = re.sub(r"\s+", " ", str(q.get("text") or "")).strip()
        if not text or text in seen:
            continue
        if limit is not None and len(out) >= limit:
            break
        seg = None
        raw_seg = q.get("seg")
        if raw_seg not in (None, ""):
            try:
                seg = int(raw_seg)
            except (TypeError, ValueError):
                continue
            if seg < 0 or seg >= len(segs):
                continue
        start = float(q.get("start") or 0)
        quote = _short(str(q.get("quote") or ""), 200)
        if seg is not None:
            row = segs[seg]
            start = float(row.get("start") or start or 0)
            if not quote:
                quote = _short(str(row.get("text") or ""), 200)
        seen.add(text)
        out.append({
            "id": f"curated-{i}", "kind": q.get("kind") or "studio",
            "kind_label": q.get("kind_label") or "Domanda di studio", "text": text,
            "quote": quote, "start": start, "timestamp": _clock(start),
            "seg": seg, "source": "curated",
        })
    return out


def suggest(session: dict, comparison_data: dict | None = None, limit: int = 6) -> list[dict]:
    out: list[dict] = curated_questions(session, limit)
    used_kinds: set[str] = set()
    used_texts: set[str] = {x["text"] for x in out}
    units = _units(session)
    by_index = {}
    for i, u in enumerate(units):
        by_index.setdefault(int(u.get("index", i)), u)

    # 1) contraddizioni numeriche già trovate dal confronto automatico
    for i, d in enumerate((comparison_data or {}).get("differenze") or []):
        if len(out) >= limit:
            break
        audio = _short(str(d.get("audio") or ""), 130)
        dispensa = _short(str(d.get("dispensa") or ""), 130)
        text = f"Nella dispensa (p. {d.get('pagina_dispensa') or '—'}) si legge {dispensa}, ma a lezione: {audio}. Qual è la versione corretta?"
        if text in used_texts:
            continue
        seconds = _seconds_from_clock(d.get("timestamp") or "")
        best = min(units, key=lambda u: abs(float(u.get("start") or 0) - (seconds or 0)), default=None) if seconds is not None else None
        seg = int(best.get("index")) if best is not None and abs(float(best.get("start") or 0) - seconds) <= 3 else None
        item = {
            "id": f"sug-comp-{i}", "kind": "contraddizione", "kind_label": KIND_LABELS["contraddizione"],
            "text": text, "quote": _short(str(d.get("dispensa") or ""), 200),
            "start": seconds if seconds is not None else (best.get("start") if best else 0),
            "timestamp": _clock(seconds if seconds is not None else (best.get("start") if best else 0)),
            "seg": seg, "source": "comparison",
        }
        out.append(item); used_texts.add(text); used_kinds.add("contraddizione")

    # 2) spunti dalle frasi della trascrizione
    kp_idx = set()
    try:
        for kp in insights.key_points(session, limit=40):
            kp_idx.add(int(kp.get("index", -1)))
    except Exception:
        pass
    candidates: list[tuple[int, int, dict]] = []
    for u in units:
        text = str(u.get("text") or "").strip()
        if len(text.split()) < 6 or text.endswith("?"):
            continue
        kind = None
        question = None
        nums = _NUM_RE.findall(text)
        if nums:
            kind = "numero"
            question = f"Su «{_short(text, 110)}»: il numero {nums[0]} vale sempre o ci sono eccezioni?"
        elif _UNIVERSAL_RE.search(text):
            w = _UNIVERSAL_RE.search(text).group(1).lower()
            kind = "universale"
            question = f"Quando dici «{w}», ci sono eccezioni? Riferimento: «{_short(text, 110)}»"
        elif _DEFINITION_RE.search(text):
            kind = "definizione"
            question = f"Puoi farmi un esempio concreto di questo passaggio: «{_short(text, 125)}»?"
        elif _COMPARE_RE.search(text):
            kind = "confronto"
            question = f"Qual è la differenza pratica tra gli elementi di «{_short(text, 125)}»?"
        elif _EXAMPLE_RE.search(text):
            kind = "esempio"
            question = f"Puoi fare un altro esempio oltre a quello citato in «{_short(text, 125)}»?"
        if not kind or kind in used_kinds or question in used_texts:
            continue
        imp = _unit_importance(text) + (2 if int(u.get("index", -1)) in kp_idx else 0)
        candidates.append((imp, -len(text), {
            "id": f"sug-{u.get('index')}-{kind}", "kind": kind, "kind_label": KIND_LABELS[kind],
            "text": question, "quote": _short(text, 200), "start": float(u.get("start") or 0),
            "timestamp": _clock(u.get("start") or 0), "seg": int(u.get("index", 0)), "source": "transcript",
        }))
    candidates.sort(key=lambda x: (x[0], x[1]), reverse=True)
    for _imp, _neg, item in candidates:
        if len(out) >= limit:
            break
        if item["kind"] in used_kinds:
            continue
        out.append(item); used_kinds.add(item["kind"]); used_texts.add(item["text"])
    return out[:limit]


def save_as_unclear(session: dict, item: dict) -> None:
    """Piccolo aiuto non usato dal server: tenuto per test/script futuri."""
    return None
