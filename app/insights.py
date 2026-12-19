"""Analisi locale della sbobina: riconoscimento delle frasi importanti.

Nessun modello o servizio esterno: si cercano parole spia tipiche delle lezioni
(«ricorda», «importante», «per l'esame», «in sintesi», …) e si assegna un
punteggio alle frasi. Le più "forti" diventano i Punti chiave mostrati
all'utente e inclusi nel contesto per l'AI.
"""
from __future__ import annotations

import re

# (etichetta mostrata, peso, espressione regolare)
_CUES: list[tuple[str, int, str]] = [
    ("ricorda", 4, r"\bricord(?:a|ate|ati|are|arsi|iamoci|o|i)\b"),
    ("da ricordare", 4, r"\bda\s+(?:ricordare|tenere\s+a\s+mente)\b"),
    ("importante", 4, r"\bimportant[ei]\b"),
    ("fondamentale", 4, r"\bfondamental[ei]\b"),
    ("essenziale", 4, r"\bessenzial[ei]\b"),
    ("cruciale", 4, r"\bcrucial[ei]\b"),
    ("attenzione", 3, r"\b(?:fate\s+|fai\s+)?attenzione\b"),
    ("esame", 3, r"\besam[ei]\b"),
    ("questo lo chiedo", 6, r"\bquesto\s+lo\s+chiedo\b"),
    ("lo chiedo", 4, r"\b(?:ve\s+)?lo\s+chiedo\b"),
    ("per l'esame", 5, r"\bper\s+l['’]esame\b"),
    ("all'esame", 5, r"\b(?:all['’]|in\s+sede\s+d['’])esame\b"),
    ("domanda d'esame", 4, r"\bdomand[ae]\s+d['’]esame\b"),
    ("ripeto", 3, r"\b(?:lo\s+)?ripet(?:o|iamo|e|ete|erò)\b"),
    ("ve lo ripeto", 5, r"\b(?:ve\s+)?lo\s+ripeto\b"),
    ("mi raccomando", 3, r"\bmi\s+raccomando\b"),
    ("non dimenticate", 4, r"\bnon\s+(?:ve\s+lo\s+)?dimentic(?:ate|are|ate)\b"),
    ("tenete presente", 3, r"\b(?:tenete|tieni|tenere)\s+presente\b"),
    ("soprattutto", 2, r"\bsoprattutto\b"),
    ("concetto chiave", 4, r"\b(?:concett[oi]|punt[oi]|parol[ae]|domand[ae]|ide[ae])\s+(?:chiave|central[ei]|important[ei])\b"),
    ("non dimenticare", 4, r"\bnon\s+dimenticare\b"),
    ("da sapere", 4, r"\bda\s+(?:sapere|studiare|memorizzare)\b"),
    ("in sintesi", 3, r"\bin\s+sintesi\b"),
    ("in conclusione", 3, r"\bin\s+conclusione\b"),
    ("riassumendo", 3, r"\briassumendo\b"),
    ("in sostanza", 2, r"\bin\s+sostanza\b"),
    ("in breve", 2, r"\bin\s+breve\b"),
    ("definizione", 2, r"\b(?:si\s+definisce|si\s+chiama|si\s+tratta\s+di|significa|consiste\s+nel|prende\s+il\s+nome\s+di)\b"),
    ("formula", 2, r"\b(?:formul[ae]|equazion[ei])\b"),
    ("principale", 2, r"\bprincipal[ei]\b"),
    ("errore comune", 3, r"\berr(?:ore|ori)\s+comun[ei]\b"),
    ("esempio", 1, r"\b(?:ad\s+esempio|per\s+esempio)\b"),
]

_COMPILED = [(label, weight, re.compile(pattern, re.IGNORECASE)) for label, weight, pattern in _CUES]


def _sentence_units(session: dict) -> list[dict]:
    """Frasi complete ricostruite dai timestamp delle parole.

    Whisper spezza i segmenti a metà frase: qui uniamo le parole fino a
    punto/interrogativo/esclamativo (o alla fine del segmento) così i Punti
    chiave sono frasi leggibili, non pezzi di segmento.
    """
    units: list[dict] = []
    current: list[dict] = []

    def flush() -> None:
        nonlocal current
        if not current:
            return
        text = re.sub(r"\s+", " ", "".join(w["text"] for w in current)).strip()
        if text:
            units.append(
                {
                    "text": text,
                    "start": current[0]["start"],
                    "end": current[-1]["end"],
                    "index": current[0]["seg"],
                    "segments": sorted({w["seg"] for w in current}),
                }
            )
        current = []

    for si, seg in enumerate(session.get("segments") or []):
        words = seg.get("words") or []
        if words:
            for w in words:
                raw = str(w.get("text") or "")
                if not raw.strip():
                    continue
                try:
                    start = float(w.get("start") or seg.get("start") or 0)
                except (TypeError, ValueError):
                    start = 0.0
                try:
                    end = float(w.get("end") or seg.get("end") or start)
                except (TypeError, ValueError):
                    end = start
                current.append({"text": raw, "start": start, "end": end, "seg": si})
                tail = raw.rstrip()
                if tail and (
                    tail[-1] in ".!?"
                    or (len(tail) > 1 and tail[-1] in "\"'»”" and tail[-2] in ".!?")
                ):
                    flush()
        else:
            text = re.sub(r"\s+", " ", str(seg.get("text") or "")).strip()
            if text:
                for part in re.split(r"(?<=[.!?])\s+", text):
                    part = part.strip()
                    if part:
                        units.append(
                            {
                                "text": part,
                                "start": float(seg.get("start") or 0),
                                "end": float(seg.get("end") or 0),
                                "index": si,
                                "segments": [si],
                            }
                        )
    flush()
    return units


def key_points(session: dict, limit: int = 5) -> list[dict]:
    """Restituisce fino a ``limit`` frasi importanti, in ordine di trascrizione.

    Ogni elemento è ``{index, segments, start, end, text, score, reasons}``:
    ``index`` è il segmento da cui inizia la frase, ``segments`` tutti quelli
    che la contengono (per evidenziarli nella trascrizione).
    """
    found: list[dict] = []
    for unit in _sentence_units(session):
        text = unit["text"]
        if not text or len(text.split()) < 3:
            continue
        score = 0
        reasons: list[str] = []
        for label, weight, rx in _COMPILED:
            if rx.search(text):
                score += weight
                reasons.append(label)
        if not reasons:
            continue
        found.append(
            {
                "index": unit["index"],
                "segments": unit["segments"],
                "start": round(float(unit["start"]), 2),
                "end": round(float(unit["end"]), 2),
                "text": text,
                "score": score,
                "reasons": reasons,
            }
        )
    if not found:
        return []
    picked = sorted(found, key=lambda k: (-k["score"], k["index"]))[: max(0, limit)]
    return sorted(picked, key=lambda k: k["index"])
