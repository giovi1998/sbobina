"""Esercizi generati localmente dal contenuto di una sbobina.

Nessun modello AI: si costruiscono cloze (numero o parola scelta da una frase
della lezione) con opzioni, più qualche domanda aperta dai Punti chiave.
Gli esercizi sono deterministici per la stessa sessione.
"""
from __future__ import annotations

import random
import re
import unicodedata

from . import insights

_NUMBER_RE = re.compile(r"\b\d+(?:[.,]\d+)?\b")
_WORD_RE = re.compile(r"[A-Za-zÀ-ÖØ-öø-ÿ]{5,}")
_STOP = set("""
della delle dello degli dalla dalle dallo nella nelle nello sugli sulla sulle sul sua suo loro questo questa questi queste quello quella quelli quelle anche come dove quando perché più molto poco ogni stesso stessa essere stato stata avere ancora dopo prima senza dentro fuori sopra sotto durante verso circa oltre fino sono viene vengono hanno abbiamo avete hanno dalla alle alla dei del nel nei negli una uno
""".split())


def _norm(text: str) -> str:
    s = unicodedata.normalize("NFKD", text or "")
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    return s.lower()


def _clock(seconds: float) -> str:
    t = max(0, int(round(float(seconds or 0))))
    return f"{t // 60:02d}:{t % 60:02d}"


def _num_float(s: str) -> float | None:
    try:
        return float(s.replace(",", "."))
    except ValueError:
        return None


def _fmt_num(x: float) -> str:
    if abs(x - round(x)) < 1e-9:
        return str(int(round(x)))
    return ("%.2f" % x).rstrip("0").rstrip(".").replace(".", ",")


def _numeric_distractors(correct: str, pool: set[str]) -> list[str]:
    f = _num_float(correct)
    candidates: list[str] = []
    for x in pool:
        if x != correct and _num_float(x) is not None:
            candidates.append(x)
    if f is not None:
        for raw in (f * 2, f / 2, f + 10, f - 10, f + 5):
            if raw > 0:
                v = _fmt_num(raw)
                if v not in (correct,):
                    candidates.append(v)
    out: list[str] = []
    for c in candidates:
        if c not in out and _norm(c) != _norm(correct):
            out.append(c)
    return out[:3]


def _word_distractors(correct: str, pool: list[str]) -> list[str]:
    target = _norm(correct)
    lens = len(correct)
    candidates = sorted({w for w in pool if _norm(w) != target}, key=lambda w: (abs(len(w) - lens), -len(w), _norm(w)))
    return candidates[:3]


def _units(session: dict) -> list[dict]:
    try:
        units = insights._sentence_units(session)
    except Exception:
        units = []
    if units:
        return units
    return [{"text": str(s.get("text") or "").strip(), "start": float(s.get("start") or 0),
             "end": float(s.get("end") or 0), "index": i, "segments": [i]}
            for i, s in enumerate(session.get("segments") or []) if str(s.get("text") or "").strip()]


def _shuffle_options(correct: str, distractors: list[str], seed: str) -> tuple[list[str], int]:
    opts = [correct] + distractors[:3]
    opts = list(dict.fromkeys(opts))
    random.Random(seed).shuffle(opts)
    return opts, opts.index(correct)


def _prompt_excerpt(text: str, start: int, end: int, max_words: int = 28) -> str:
    """Estratto leggibile attorno alla lacuna: le frasi del live possono essere lunghissime."""
    tokens = list(re.finditer(r"\S+", text))
    if len(tokens) <= max_words:
        return text[:start] + "_____" + text[end:]
    target = next((i for i, t in enumerate(tokens) if t.end() > start and t.start() < end), None)
    if target is None:
        return text[:start] + "_____" + text[end:]
    half = max_words // 2
    a = max(0, target - half)
    b = min(len(tokens), a + max_words)
    if b - a < max_words:
        a = max(0, b - max_words)
    core = text[tokens[a].start():tokens[b - 1].end()]
    rel_start = start - tokens[a].start()
    rel_end = end - tokens[a].start()
    prompt = core[:rel_start] + "_____" + core[rel_end:]
    if a > 0:
        prompt = "… " + prompt
    if b < len(tokens):
        prompt += " …"
    return prompt


def generate_exercises(session: dict, limit: int = 6) -> list[dict]:
    units = _units(session)
    if not units:
        return []
    all_numbers = {m.group(0) for u in units for m in _NUMBER_RE.finditer(str(u.get("text") or ""))}
    all_words: list[str] = []
    seen_words: set[str] = set()
    for u in units:
        for m in _WORD_RE.finditer(str(u.get("text") or "")):
            w = m.group(0)
            if _norm(w) in _STOP or _norm(w) in seen_words:
                continue
            seen_words.add(_norm(w))
            all_words.append(w)

    try:
        kp = insights.key_points(session, limit=20)
        kp_score = {int(k.get("index", -1)): float(k.get("score") or 0) for k in kp}
    except Exception:
        kp_score = {}

    out: list[dict] = []
    used_texts: set[str] = set()
    for u in sorted(enumerate(units), key=lambda pair: (-kp_score.get(int(pair[1].get("index", -1)), 0), pair[0])):
        if len(out) >= limit:
            break
        text = str(u[1].get("text") or "").strip()
        if len(text.split()) < 5 or text.endswith("?"):
            continue
        key = _norm(text)
        if key in used_texts:
            continue
        idx = int(u[1].get("index", 0))
        start = float(u[1].get("start") or 0)
        timestamp = _clock(start)

        m = _NUMBER_RE.search(text)
        if m is not None:
            correct = m.group(0)
            distractors = _numeric_distractors(correct, all_numbers)
            if len(distractors) >= 3:
                prompt = _prompt_excerpt(text, m.start(), m.end())
                opts, ci = _shuffle_options(correct, distractors, f"{session.get('id')}:{idx}:num")
                out.append({"id": f"ex-{idx}-num", "kind": "cloze", "prompt": prompt, "options": opts,
                            "correct_index": ci, "correct": correct, "quote": prompt.replace("_____", correct),
                            "start": round(start, 2), "timestamp": timestamp, "segment": idx,
                            "explanation": "Testo della lezione: «" + prompt.replace("_____", correct) + "»"})
                used_texts.add(key)
                continue
        # parola: la più lunga non-banale della frase, con 3 distrattori dal resto della lezione
        words = [w for w in _WORD_RE.findall(text) if _norm(w) not in _STOP]
        if not words:
            continue
        correct = max(words, key=lambda w: (len(w), w))
        distractors = _word_distractors(correct, all_words)
        if len(distractors) < 3:
            continue
        # sostituzione della prima occorrenza esatta (case-insensitive via re.escape)
        m = re.search(re.escape(correct), text)
        if not m:
            continue
        prompt = _prompt_excerpt(text, m.start(), m.end())
        opts, ci = _shuffle_options(correct, distractors, f"{session.get('id')}:{idx}:word")
        out.append({"id": f"ex-{idx}-word", "kind": "cloze", "prompt": prompt, "options": opts,
                    "correct_index": ci, "correct": correct, "quote": prompt.replace("_____", correct),
                    "start": round(start, 2), "timestamp": timestamp, "segment": idx,
                    "explanation": "Testo della lezione: «" + prompt.replace("_____", correct) + "»"})
        used_texts.add(key)

    # una domanda aperta dai Punti chiave, se c'è spazio
    if len(out) < limit:
        try:
            for k in insights.key_points(session, limit=2):
                text = str(k.get("text") or "").strip()
                if not text or _norm(text) in used_texts:
                    continue
                start = float(k.get("start") or 0)
                out.append({"id": f"ex-open-{int(k.get('index') or 0)}", "kind": "open",
                            "prompt": "Spiega con parole tue: «" + text + "»",
                            "sample": "Risposta possibile: «" + text + "»",
                            "quote": text, "start": round(start, 2), "timestamp": _clock(start),
                            "segment": int(k.get("index") or 0),
                            "explanation": "Punto chiave della lezione: «" + text + "»"})
                break
        except Exception:
            pass
    return out[:limit]
