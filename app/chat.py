"""Chat locale sulle trascrizioni: ricerca per parole e frasi con fonti verificabili.

Non è un modello generativo: restituisce i passaggi più pertinenti della
trascrizione, col titolo della sbobina e il minuto. Tutto avviene sul computer.
"""
from __future__ import annotations

import re
import unicodedata

from . import insights

_WORD = re.compile(r"[a-z0-9]+")
_STOP = set("""
a ad al alla allo ai agli alle anche ancora avere avete abbiamo aveva avevo avuto
che chi ci con cosa cosi cui da dal dalla dalle dai dagli degli dell della delle dello di
dopo dove dovrei dovrei dovrebbe dovresti durante e ed essere era erano fatto fare
fra gli grazie ha hai hanno ho i il in io la le lei lo loro lui ma me mi mia mie mio miei
molto ne negli nel nella nelle nei noi non nostra nostre nostro nostri o ogni oppure per
perche perciò perché più poco poi posso potrebbe potrei puo può quale quali quando quanti
quanto quella quelle quelli quello questa queste questi questo qui se sei si sia siete
siamo solo sono sopra sotto sta stato su sua sue sui sul sull sulla sulle suo suoi
tra tu tua tue tuo tuoi un una uno vi voi vostra vostre vostro vostri
dimmi spiega spiegami riassumi parlami dammi cerca cerca di parola parole frase frasi
lezione lezioni sbobina sbobine argomento argomenti
""".split())


def normalize(text: str) -> str:
    s = unicodedata.normalize("NFKD", text or "")
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    return re.sub(r"\s+", " ", s.lower()).strip()


def terms(text: str) -> list[str]:
    out: list[str] = []
    for w in _WORD.findall(normalize(text)):
        if len(w) < 2 or w in _STOP or w.isdigit():
            continue
        if w not in out:
            out.append(w)
    return out


def _clock(seconds: float) -> str:
    total = max(0, int(round(float(seconds or 0))))
    return f"{total // 60:02d}:{total % 60:02d}"


def _short(text: str, n: int = 420) -> str:
    text = re.sub(r"\s+", " ", text or "").strip()
    if len(text) <= n:
        return text
    cut = text[: n - 1].rsplit(" ", 1)[0]
    return cut.rstrip(" ,;:") + "…"


def search(question: str, sessions: list[dict], *, limit: int = 5) -> dict:
    """Cerca i passaggi più pertinenti in tutte le sbobine passate."""
    q = re.sub(r"\s+", " ", (question or "").strip())
    qtokens = terms(q)
    normalized_q = normalize(q)
    note = "Ricerca locale nelle trascrizioni: risponde con i passaggi trovati, non è un modello generativo."
    if not q:
        raise ValueError("Scrivi una domanda")
    if not qtokens:
        return {"query": q, "results": [], "note": note,
                "message": "La domanda contiene solo parole comuni: prova con un concetto specifico, per esempio «fotosintesi»."}
    try:
        limit = max(1, min(10, int(limit)))
    except (TypeError, ValueError):
        limit = 5
    found: list[dict] = []
    seen: set[tuple[str, str]] = set()
    for s in sessions:
        sid = str(s.get("id") or "")
        title = s.get("title") or "Senza titolo"
        score_title = len(set(qtokens) & set(terms(title + " " + " ".join(s.get("tags") or []))))
        try:
            units = insights._sentence_units(s)
        except Exception:
            units = []
        for u in units:
            text = str(u.get("text") or "").strip()
            if len(text) < 8:
                continue
            nt = normalize(text)
            utokens = set(terms(nt))
            matched = [t for t in qtokens if t in utokens]
            if not matched:
                continue
            score = len(matched) * 10.0 + (len(matched) / len(qtokens)) * 8.0
            if normalized_q in nt:
                score += 24.0
            for t in matched:
                score += min(nt.count(t), 4) * 0.4
            score += score_title * 0.6
            start = float(u.get("start") or 0)
            key = (sid, nt)
            if key in seen:
                continue
            seen.add(key)
            found.append({
                "session_id": sid, "session_title": title, "start": round(start, 2),
                "timestamp": _clock(start), "text": _short(text, 430),
                "score": round(score, 2), "matched_terms": matched,
                "url": "#/session/" + sid,
            })
    found.sort(key=lambda x: (-x["score"], x["timestamp"], x["session_title"]))
    results = found[:limit]
    if not results:
        message = "Non ho trovato passaggi pertinenti. Prova con una parola chiave o con meno parole."
    else:
        message = f"Ho trovato {len(found)} passaggi pertinenti: ecco i {len(results)} più vicini alla domanda."
    return {"query": q, "results": results, "note": note, "message": message, "total_matches": len(found)}
