"""Schema vivo: titoli/passaggi e definizioni estratti mentre la lezione cresce.

Euristiche puramente locali sulle frasi già trascritte più l'anteprima
``interim``. Nessun modello AI: lo schema è una bozza che si aggiorna a ogni
nuovo segmento e aiuta a seguire il filo durante la registrazione.
"""
from __future__ import annotations

import re

from . import insights

_TOPIC_CUES = [
    re.compile(r"\b(?:oggi|adesso|ora)\s+(?:parliamo|affrontiamo|vediamo|studiamo|trattiamo|iniziamo|cominciamo)\s+(?:a\s+parlare\s+)?(?P<topic>[^.;!?]{3,80})", re.I),
    re.compile(r"\b(?:parliamo|discutiamo|trattiamo|affrontiamo|studiamo)\s+(?:di|del|dello|della|dei|degli|delle|dell[’']|come|su)\s+(?P<topic>[^.;!?]{3,80})", re.I),
    re.compile(r"\b(?:il|la|l[’'])?\s*(?:tema|argomento|titolo)\s+(?:di oggi\s+|della lezione\s+|del corso\s+)?(?:è|sarà|riguarda|parla di|tratta di)\s+(?P<topic>[^.;!?]{3,80})", re.I),
    re.compile(r"\b(?:primo|secondo|terzo|quarto|quinto|sesto|ultimo|prossimo)\s+(?:punto|argomento|tema|passo|concetto|parte|capitolo|paragrafo)\s*[:,–-]?\s*(?P<topic>[^.;!?]{3,80})", re.I),
    re.compile(r"\b(?:passiamo|passo|veniamo|arriviamo)\s+(?:ad|al|alla|allo|ai|agli|alle|a)\s+(?P<topic>[^.;!?]{3,80})", re.I),
    re.compile(r"\b(?:iniziamo|cominciamo)\s+(?:con|da|dalla|dal|dalle|dai|dallo|dalla)\s+(?P<topic>[^.;!?]{3,80})", re.I),
    re.compile(r"\b(?:la\s+lezione|il\s+capitolo|questo\s+argomento)\s+(?:di\s+oggi\s+)?(?:riguarda|parla\s+di|tratta\s+di|si\s+occupa\s+di)\s+(?P<topic>[^.;!?]{3,80})", re.I),
]

_DEF_PATTERNS = [
    re.compile(r"^(?P<term>[^,;:]{2,60}?)\s+(?:è|sono)\s+(?P<def>.+)$", re.I),
    re.compile(r"^(?P<term>[^,;:]{2,60}?)\s+(?:significa|vuol\s+dire|consiste\s+in|consiste\s+nel|consiste\s+in|si\s+riferisce\s+a|corrisponde\s+a)\s+(?P<def>.+)$", re.I),
    re.compile(r"^(?P<term>[^,;:]{2,60}?)\s+(?:si\s+definisce|si\s+chiama)\s+(?P<def>.+)$", re.I),
    re.compile(r"^(?P<term>[^,;:]{2,60}?)\s+(?:prende\s+il\s+nome\s+di)\s+(?P<def>.+)$", re.I),
]

_BAD_TERMS = {
    "questo", "questa", "questi", "queste", "quello", "quella", "quelli", "quelle", "esso", "essa", "ciò",
    "loro", "noi", "voi", "io", "tu", "egli", "ella", "lui", "lei", "che", "cui", "quando", "dove", "perché",
    "ma", "e", "ed", "o", "quindi", "allora", "ora", "poi", "qui", "qua", "prima", "dopo", "dopo che",
    "il", "lo", "la", "i", "gli", "le", "un", "uno", "una", "questo", "questa", "questi", "queste",
}

_ARTICLE = re.compile(r"^(?:(?:il|lo|la|i|gli|le|un|uno|una|dei|degli|delle|di|del|dello|della|dell[’']|dai|dalle|dal|dalla|dal|dallo)\s+)", re.I)


def _clock(seconds: float) -> str:
    t = max(0, int(round(float(seconds or 0))))
    return f"{t // 60:02d}:{t % 60:02d}"


def _clean_topic(raw: str) -> str:
    s = re.sub(r"\s+", " ", raw or "").strip(" ,:;.–-")
    s = re.sub(r"^(?:di|del|dello|della|dei|degli|delle|dell[’']|il|lo|la|i|gli|le|un|uno|una|a|ad|al|alla|allo|ai|agli|alle)\s+", "", s, flags=re.I)
    s = s.strip(" ,:;.–-")
    if len(s) > 82:
        s = s[:79].rstrip() + "…"
    return (s[:1].upper() + s[1:]) if s else ""


def _term_key(term: str) -> str:
    return _ARTICLE.sub("", term.strip().lower()).strip(" ,:;.–-")


def _definitions(units: list[dict]) -> list[dict]:
    found: list[dict] = []
    seen: set[str] = set()
    for u in units:
        text = str(u.get("text") or "").strip()
        if not text or text.endswith("?") or len(text.split()) < 4:
            continue
        clean = re.sub(r"\s+", " ", text).strip(" .;")
        if not clean:
            continue
        for rx in _DEF_PATTERNS:
            m = rx.match(clean)
            if not m:
                continue
            term = re.sub(r"\s+", " ", m.group("term")).strip(" ,;:–-")
            definition = m.group("def").strip(" .;")
            words = term.split()
            key = _term_key(term)
            if not key or key in _BAD_TERMS or len(words) > 7 or len(term) < 2 or len(definition) < 8:
                continue
            if len(definition) > 260:
                definition = definition[:257].rstrip() + "…"
            if key in seen:
                break
            seen.add(key)
            start = float(u.get("start") or 0)
            found.append({
                "term": term[:1].upper() + term[1:],
                "definition": definition,
                "text": text,
                "start": round(start, 2),
                "timestamp": _clock(start),
            })
            break
    return found


def build_live_schema(segments: list[dict], interim: str = "", *, max_topics: int = 10, max_definitions: int = 10) -> dict:
    """Costruisce lo schema corrente da tutti i segmenti live."""
    segs = list(segments or [])
    interim = re.sub(r"\s+", " ", interim or "").strip()
    if interim:
        last_start = float(segs[-1].get("end") or segs[-1].get("start") or 0) if segs else 0.0
        segs = segs + [{"start": last_start, "end": last_start, "text": interim, "words": []}]
    units = insights._sentence_units({"segments": segs})
    topics: list[dict] = []
    seen: set[str] = set()
    for u in units:
        text = str(u.get("text") or "").strip()
        if not text or len(text.split()) < 3:
            continue
        for rx in _TOPIC_CUES:
            m = rx.search(text)
            if not m:
                continue
            clean = _clean_topic(m.group("topic"))
            key = clean.lower().strip(" .")
            if not clean or len(clean.split()) < 1 or key in seen:
                continue
            seen.add(key)
            start = float(u.get("start") or 0)
            topics.append({"text": clean, "start": round(start, 2), "timestamp": _clock(start)})
            break
    defs = _definitions(units)
    words = sum(len(str(s.get("text") or "").split()) for s in (segments or []))
    return {
        "topics": topics[:max_topics],
        "definitions": defs[:max_definitions],
        "counts": {"topics": min(len(topics), max_topics), "definitions": min(len(defs), max_definitions), "words": words},
        "has_content": bool(topics or defs),
    }
