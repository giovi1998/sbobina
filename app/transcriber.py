"""Wrapper di faster-whisper: caricamento modelli, trascrizione, serializzazione."""

from __future__ import annotations

import gc
import logging
import os
import re
import threading
from contextlib import contextmanager
from typing import Any, Callable, Iterator

from . import catalog

logger = logging.getLogger("sbobina.transcriber")


class ModelUnavailable(RuntimeError):
    """Il modello richiesto non è presente o non può essere caricato."""


class TranscriptionCancelled(Exception):
    """Richiesta di annullamento durante la trascrizione."""


def cpu_threads() -> int:
    return max(1, min(8, os.cpu_count() or 4))


def normalize_language(language: str | None) -> str | None:
    if not language or language == "auto":
        return None
    return language


def serialize_segment(seg: Any, offset: float = 0.0) -> dict:
    """Converte un Segment di faster-whisper in un dizionario JSON-friendly."""
    seg_start = float(getattr(seg, "start", 0.0) or 0.0)
    seg_end = float(getattr(seg, "end", seg_start) or seg_start)
    if seg_end < seg_start:
        seg_end = seg_start
    words: list[dict] = []
    raw_words = getattr(seg, "words", None) or []
    for w in raw_words:
        try:
            ws = getattr(w, "start", None)
            we = getattr(w, "end", None)
            ws = float(ws) if ws is not None else seg_start
            we = float(we) if we is not None else ws
            if we < ws:
                we = ws
            prob = getattr(w, "probability", None)
            prob = float(prob) if prob is not None else 0.0
            words.append(
                {
                    "start": round(max(0.0, ws + offset), 2),
                    "end": round(max(0.0, we + offset), 2),
                    "text": getattr(w, "word", "") or "",
                    "probability": round(prob, 3),
                }
            )
        except (TypeError, ValueError):
            continue
    return {
        "start": round(max(0.0, seg_start + offset), 2),
        "end": round(max(0.0, seg_end + offset), 2),
        "text": (getattr(seg, "text", "") or "").strip(),
        "words": words,
    }


def words_for_edited_text(
    text: str,
    start: float,
    end: float,
    old_words: list[dict] | None = None,
) -> list[dict]:
    """Ricostruisce i timestamp parola dopo una correzione manuale di una frase.

    Se il numero di parole non cambia si conservano i tempi originali (si
    sono corretti solo spelling/punteggiatura). Altrimenti il tempo della
    frase viene ridistribuito in proporzione alla lunghezza delle parole.
    """
    tokens = [m.group(0) for m in re.finditer(r"\s*\S+", str(text or ""))]
    if not tokens:
        return []
    start = float(start or 0.0)
    end = max(start + 0.01, float(end or start + 0.01))
    old = old_words or []
    if len(old) == len(tokens):
        out: list[dict] = []
        for i, token in enumerate(tokens):
            prev = old[i] or {}
            ws = max(start, min(end, float(prev.get("start", start))))
            we = max(ws, min(end, float(prev.get("end", ws))))
            out.append(
                {
                    "start": round(ws, 2),
                    "end": round(we, 2),
                    "text": token,
                    "probability": float(prev.get("probability", 0.0) or 0.0),
                }
            )
        return out
    weights = [max(1, len(tok.strip())) for tok in tokens]
    total = float(sum(weights)) or 1.0
    span = end - start
    out = []
    acc = 0.0
    for token, weight in zip(tokens, weights):
        ws = start + span * acc / total
        acc += weight
        we = start + span * acc / total
        out.append(
            {
                "start": round(ws, 2),
                "end": round(max(ws + 0.01, we), 2),
                "text": token,
                "probability": 0.0,
            }
        )
    return out


class ModelManager:
    """Mantiene in memoria un solo modello per volta (risparmia RAM)."""

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._model: Any = None
        self._name: str | None = None

    @property
    def loaded_name(self) -> str | None:
        return self._name

    def is_available(self, name: str) -> bool:
        return catalog.find_model_path(name) is not None

    @contextmanager
    def acquire(self, name: str, on_load: Callable[[], None] | None = None) -> Iterator[Any]:
        """Acquisisce il lock del modello e lo carica se necessario.

        Il lock resta bloccato per tutta la durata del blocco ``with``: le
        trascrizioni sono quindi serializzate (nessun uso concorrente del modello).
        """
        with self._lock:
            if self._model is None or self._name != name:
                path = catalog.find_model_path(name)
                if path is None:
                    raise ModelUnavailable(
                        f"Il modello «{name}» non è disponibile. Puoi scaricarlo dalle Impostazioni."
                    )
                if self._model is not None:
                    self._model = None
                    self._name = None
                    gc.collect()
                if on_load is not None:
                    try:
                        on_load()
                    except Exception:  # noqa: BLE001
                        pass
                try:
                    from faster_whisper import WhisperModel

                    model = WhisperModel(
                        str(path),
                        device="cpu",
                        compute_type="int8",
                        cpu_threads=cpu_threads(),
                        num_workers=1,
                    )
                except Exception as exc:  # noqa: BLE001
                    logger.exception("Caricamento del modello %s fallito", name)
                    raise ModelUnavailable(
                        f"Non riesco a caricare il modello «{name}»: {exc}"
                    ) from exc
                self._model = model
                self._name = name
            yield self._model

    def unload(self) -> None:
        with self._lock:
            self._model = None
            self._name = None
            gc.collect()


def run_transcription(
    model: Any,
    audio: Any,
    *,
    language: str | None = None,
    prompt: str | None = None,
    vad_filter: bool = False,
    beam_size: int = 5,
    word_timestamps: bool = True,
    without_timestamps: bool = False,
    temperature: float | list[float] | None = None,
    on_segment: Callable[[dict], None] | None = None,
    should_cancel: Callable[[], bool] | None = None,
    on_progress: Callable[[dict], None] | None = None,
) -> tuple[list[dict], Any]:
    """Trascrive ``audio`` (np.float32 16 kHz o percorso) e restituisce (segmenti, info)."""
    lang = normalize_language(language)
    kwargs: dict[str, Any] = {
        "language": lang,
        "task": "transcribe",
        "beam_size": beam_size,
        "vad_filter": vad_filter,
        "word_timestamps": word_timestamps,
        "without_timestamps": without_timestamps,
        "condition_on_previous_text": False,
        "initial_prompt": (prompt or "").strip() or None,
    }
    if vad_filter:
        kwargs["vad_parameters"] = {"min_silence_duration_ms": 500, "speech_pad_ms": 200}
    if temperature is not None:
        kwargs["temperature"] = temperature

    segment_iter, info = model.transcribe(audio, **kwargs)
    results: list[dict] = []
    for seg in segment_iter:
        if should_cancel is not None and should_cancel():
            raise TranscriptionCancelled()
        item = serialize_segment(seg)
        results.append(item)
        if on_segment is not None:
            on_segment(item)
        if on_progress is not None:
            try:
                on_progress(item)
            except Exception:  # noqa: BLE001
                pass
    if should_cancel is not None and should_cancel():
        raise TranscriptionCancelled()
    return results, info
