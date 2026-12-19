"""Simulazione d'esame locale e mista: cloze + domande aperte dalle sbobine."""
from __future__ import annotations

from . import exercises, suggestions


class ExamError(ValueError):
    pass


def _norm(text: str) -> str:
    return " ".join((text or "").lower().split())


def _closed(session: dict) -> list[dict]:
    out = []
    for ex in exercises.generate_exercises(session, limit=30):
        out.append({
            "type": "multiple", "prompt": ex.get("prompt") or "",
            "options": list(ex.get("options") or []), "correct_index": int(ex.get("correct_index") or 0),
            "explanation": ex.get("explanation") or "", "quote": ex.get("quote") or "",
            "session_id": session.get("id"), "session_title": session.get("title") or "Senza titolo",
            "start": ex.get("start") or 0, "timestamp": ex.get("timestamp") or "00:00",
            "source": "exercise", "kind_label": "Scelta multipla",
        })
    return out


def _open(session: dict) -> list[dict]:
    out = []
    try:
        items = suggestions.suggest(session, None, limit=30)
    except Exception:
        items = []
    for q in items:
        text = str(q.get("text") or "").strip()
        if not text:
            continue
        out.append({
            "type": "open", "prompt": text, "reference": q.get("quote") or q.get("explanation") or "",
            "kind_label": q.get("kind_label") or "Domanda aperta", "source": q.get("source") or "suggestion",
            "session_id": session.get("id"), "session_title": session.get("title") or "Senza titolo",
            "start": q.get("start") or 0, "timestamp": q.get("timestamp") or "00:00",
        })
    return out


def build_exam(sessions: list[dict], *, session_id: str | None = None, count: int = 5) -> dict:
    """Costruisce un esame dalle sessioni richieste, alternando tipi e sbobine."""
    if isinstance(count, bool):
        raise ExamError("Numero di domande non valido")
    try:
        count = int(count)
    except (TypeError, ValueError) as exc:
        raise ExamError("Numero di domande non valido") from exc
    if count < 1 or count > 20:
        raise ExamError("Numero di domande non valido: scegli tra 1 e 20")
    chosen = list(sessions or [])
    if session_id:
        chosen = [s for s in chosen if s.get("id") == session_id]
        if not chosen:
            raise ExamError("Sbobina non trovata")
    if not chosen:
        raise ExamError("Nessuna sbobina in libreria: carica una lezione prima di generare la simulazione")

    # Ogni sessione ha due pool: a scelta multipla e aperte. Alternanza 1:1,
    # girando fra le sessioni; così un esame su tutte le sbobine non pesca solo da una.
    pools: list[dict] = []
    for s in sorted(chosen, key=lambda x: (x.get("created_at") or "", x.get("id") or "")):
        closed = _closed(s)
        opened = _open(s)
        seen_closed = set()
        closed = [q for q in closed if not (_norm(q.get("prompt")) in seen_closed or seen_closed.add(_norm(q.get("prompt"))))]
        seen_open = set()
        opened = [q for q in opened if not (_norm(q.get("prompt")) in seen_open or seen_open.add(_norm(q.get("prompt"))))]
        pools.append({"session": s, "closed": list(reversed(closed)), "open": list(reversed(opened))})

    selected: list[dict] = []
    seen_prompts: set[str] = set()
    cursor = 0
    while len(selected) < count:
        progressed = False
        for _ in range(len(pools)):
            info = pools[cursor % len(pools)]
            cursor += 1
            n_open = sum(1 for q in selected if q["type"] == "open")
            want_open = n_open < len(selected) - n_open
            order = [("open", info["open"]), ("closed", info["closed"])] if want_open else [("closed", info["closed"]), ("open", info["open"])]
            for typ, pool in order:
                while pool:
                    q = pool.pop()
                    key = _norm(q.get("prompt"))
                    if not key or key in seen_prompts:
                        continue
                    seen_prompts.add(key)
                    selected.append(q)
                    progressed = True
                    break
                if progressed:
                    break
            if progressed:
                break
        if not progressed:
            break

    if not selected:
        raise ExamError("Non ci sono abbastanza contenuti per creare una simulazione: aggiungi testo alle sbobine")
    for i, q in enumerate(selected, 1):
        q["id"] = f"exam-{i}"

    titles = [s.get("title") or "Senza titolo" for s in chosen]
    closed_n = sum(1 for q in selected if q["type"] == "multiple")
    open_n = len(selected) - closed_n
    return {
        "id": "local-" + (session_id or "all")[:18],
        "title": "Simulazione d’esame" + (" — " + chosen[0].get("title", "") if session_id and chosen else " — tutte le sbobine"),
        "questions": selected,
        "requested": count,
        "actual": len(selected),
        "counts": {"multiple": closed_n, "open": open_n},
        "scope": {"session_id": session_id or None, "session_titles": titles},
        "note": "Simulazione generata localmente da esercizi e domande della trascrizione. Le domande aperte non hanno voto automatico: confronta la tua risposta col passaggio di riferimento.",
    }
