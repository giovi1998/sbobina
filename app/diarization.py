"""Riconoscimento degli interlocutori (diarizzazione) con sherpa-onnx.

Modello: pyannote segmentation 3.0 (ONNX) + 3D-Speaker CAM++ (ONNX).
Gira in CPU, senza torch né servizi esterni. La chiamata è opzionale e
post-trascrizione: assegna un campo ``speaker`` (0,1,…) a ogni frase.
"""
from __future__ import annotations

import logging
import os
import threading
import time
from pathlib import Path

import numpy as np

from . import audio as audio_utils
from . import paths
from .store import now_iso

logger = logging.getLogger("sbobina.diarization")

SEGMENTATION_SUBDIR = "sherpa-onnx-pyannote-segmentation-3-0"
SEGMENTATION_FILE = "model.onnx"
EMBEDDING_FILE = "3dspeaker_speech_campplus_sv_zh-cn_16k-common.onnx"
MODEL_LABEL = "pyannote segmentation 3.0 + CAM++"


class DiarizationError(RuntimeError):
    pass


def model_paths(models_dir: Path | str | None = None) -> tuple[Path, Path]:
    base = Path(models_dir) if models_dir is not None else paths.models_dir()
    base = base / "diarization"
    return (
        base / SEGMENTATION_SUBDIR / SEGMENTATION_FILE,
        base / EMBEDDING_FILE,
    )


def model_status(models_dir: Path | str | None = None) -> dict:
    seg, emb = model_paths(models_dir)
    ok = seg.is_file() and emb.is_file()
    return {"available": ok, "segmentation": str(seg), "embedding": str(emb)}


def available(models_dir: Path | str | None = None) -> bool:
    return bool(model_status(models_dir)["available"])


def diarize_pcm(
    pcm: np.ndarray,
    *,
    threshold: float = 0.5,
    num_speakers: int = -1,
    num_threads: int | None = None,
    window_shift_ratio: float = 0.1,
    on_progress=None,
) -> list[dict]:
    """Restituisce segmenti {'start','end','speaker'} (tempi in secondi)."""
    seg_model, emb_model = model_paths()
    if not (seg_model.is_file() and emb_model.is_file()):
        raise DiarizationError(
            "Modelli di riconoscimento voci non trovati in models/diarization"
        )
    try:
        import sherpa_onnx
    except Exception as exc:  # noqa: BLE001
        raise DiarizationError("sherpa-onnx non è installato") from exc

    threads = int(num_threads or min(4, os.cpu_count() or 2))
    cfg = sherpa_onnx.OfflineSpeakerDiarizationConfig(
        segmentation=sherpa_onnx.OfflineSpeakerSegmentationModelConfig(
            pyannote=sherpa_onnx.OfflineSpeakerSegmentationPyannoteModelConfig(
                model=str(seg_model), window_shift_ratio=float(window_shift_ratio)
            ),
            num_threads=threads,
        ),
        embedding=sherpa_onnx.SpeakerEmbeddingExtractorConfig(
            model=str(emb_model), num_threads=threads
        ),
        clustering=sherpa_onnx.FastClusteringConfig(
            num_clusters=int(num_speakers), threshold=float(threshold)
        ),
        min_duration_on=0.3,
        min_duration_off=0.5,
    )
    if not cfg.validate():
        raise DiarizationError("Configurazione diarizzazione non valida")
    sd = sherpa_onnx.OfflineSpeakerDiarization(cfg)
    arr = np.ascontiguousarray(pcm, dtype=np.float32)

    def callback(done: int, total: int) -> int:
        if on_progress:
            try:
                on_progress(float(done) / float(total or 1))
            except Exception:  # noqa: BLE001
                pass
        return 0

    try:
        result = sd.process(arr, callback=callback).sort_by_start_time()
    except Exception as exc:  # noqa: BLE001
        raise DiarizationError(f"Diarizzazione non riuscita: {exc}") from exc
    out: list[dict] = []
    for r in result:
        start = max(0.0, float(r.start))
        end = max(start, float(r.end))
        if end - start > 0.05:
            out.append({"start": round(start, 2), "end": round(end, 2), "speaker": int(r.speaker)})
    return out


def assign_speakers(segments: list[dict], diar_segments: list[dict]) -> tuple[list[dict], list[dict]]:
    """Assegna a ogni frase l'interlocutore con più sovrapposizione.

    I cluster vengono rinumerati per tempo di parola decrescente
    (Interlocutore 1 = chi parla di più). Restituisce (frasi, statistiche).
    """
    assignment: list[int | None] = []
    for seg in segments:
        s = float(seg.get("start") or 0.0)
        e = max(s, float(seg.get("end") or s))
        overlap: dict[int, float] = {}
        for d in diar_segments:
            o = min(e, float(d["end"])) - max(s, float(d["start"]))
            if o > 0:
                sp = int(d["speaker"])
                overlap[sp] = overlap.get(sp, 0.0) + o
        if overlap:
            assignment.append(max(overlap, key=overlap.get))
        else:
            assignment.append(None)

    # Frasi senza alcuna sovrapposizione (es. ultima sillaba o «pausa»):
    # eredita il parlante del segmento temporalmente più vicino.
    original = list(assignment)
    for i, sp in enumerate(original):
        if sp is not None or not segments:
            continue
        s = float(segments[i].get("start") or 0.0)
        e = max(s, float(segments[i].get("end") or s))
        best_j, best_gap = -1, float("inf")
        for j, other in enumerate(original):
            if other is None or j == i:
                continue
            os_ = float(segments[j].get("start") or 0.0)
            oe = max(os_, float(segments[j].get("end") or os_))
            gap = max(s - oe, os_ - e, 0.0)
            if gap < best_gap:
                best_j, best_gap = j, gap
        if best_j >= 0:
            assignment[i] = original[best_j]

    durations: dict[int, float] = {}
    for seg, sp in zip(segments, assignment):
        if sp is not None:
            durations[sp] = durations.get(sp, 0.0) + max(0.0, float(seg.get("end") or 0) - float(seg.get("start") or 0))
    order = sorted(durations, key=lambda x: (-durations[x], x))
    remap = {old: new for new, old in enumerate(order)}

    out: list[dict] = []
    stats = []
    for new_id, old in enumerate(order):
        nseg = sum(1 for x in assignment if x == old)
        stats.append(
            {
                "speaker": new_id,
                "label": f"Interlocutore {new_id + 1}",
                "segments": nseg,
                "seconds": round(durations[old], 2),
            }
        )
    for seg, sp in zip(segments, assignment):
        copy = dict(seg)
        if sp is None:
            copy.pop("speaker", None)
        else:
            copy["speaker"] = remap[sp]
        out.append(copy)
    return out, stats


class DiarizationManager:
    """Un job diarizzazione per sessione, in un thread daemon."""

    def __init__(self, store) -> None:
        self.store = store
        self._lock = threading.RLock()
        self._states: dict[str, dict] = {}
        self._threads: dict[str, threading.Thread] = {}

    def available(self) -> bool:
        return available()

    def state(self, sid: str) -> dict:
        with self._lock:
            st = self._states.get(sid)
            if st is not None:
                return dict(st)
        session = self.store.get(sid)
        if not session:
            return {"state": "missing"}
        d = session.get("diarization")
        if isinstance(d, dict) and d.get("done"):
            return {"state": "done", "speaker_count": int(d.get("speaker_count") or 0), "diarization": d}
        return {"state": "available" if self.available() else "unavailable"}

    def start(self, sid: str) -> dict:
        session = self.store.get(sid)
        if session is None:
            raise DiarizationError("Sbobina non trovata")
        with self._lock:
            cur = self._states.get(sid)
            if cur and cur.get("state") in ("running", "done"):
                return dict(cur)
            if isinstance(session.get("diarization"), dict) and session["diarization"].get("done"):
                return {"state": "done", "speaker_count": int(session["diarization"].get("speaker_count") or 0)}
            if not self.available():
                raise DiarizationError("Modelli per riconoscere le voci non disponibili")
            self._states[sid] = {"state": "running", "progress": 0.0, "stage": "Riconosco chi parla…"}
            th = threading.Thread(target=self._run, args=(sid,), name=f"diarize-{sid[:8]}", daemon=True)
            self._threads[sid] = th
            th.start()
            return dict(self._states[sid])

    def _set_progress(self, sid: str, frac: float) -> None:
        with self._lock:
            st = self._states.get(sid)
            if st is not None and st.get("state") == "running":
                st["progress"] = round(min(1.0, max(0.0, float(frac))), 3)
                st["stage"] = f"Riconosco chi parla… {int(st['progress'] * 100)}%"

    def _run(self, sid: str) -> None:
        started = time.time()
        try:
            session = self.store.get(sid)
            if not session:
                raise DiarizationError("Sbobina non trovata")
            pcm = audio_utils.read_wav_pcm(self.store.audio_path(sid))
            if pcm.size < audio_utils.SR * 0.5:
                raise DiarizationError("La registrazione è troppo breve per riconoscere le voci")
            res = diarize_pcm(pcm, on_progress=lambda f: self._set_progress(sid, f))
            if not res:
                raise DiarizationError("Non ho riconosciuto voci in questa registrazione")
            session = self.store.get(sid)
            if not session:
                raise DiarizationError("Sbobina eliminata durante l'analisi")
            segs = session.get("segments") or []
            new_segs, stats = assign_speakers(segs, res)
            session["segments"] = new_segs
            session["diarization"] = {
                "done": True,
                "model": MODEL_LABEL,
                "speaker_count": len(stats),
                "speakers": stats,
                "segments": len(new_segs),
                "seconds": round(time.time() - started, 1),
                "finished_at": now_iso(),
            }
            session["updated_at"] = now_iso()
            self.store.save(session)
            with self._lock:
                self._states[sid] = {"state": "done", "speaker_count": len(stats), "progress": 1.0}
            logger.info("Diarizzazione %s: %d interlocutori, %.1f s", sid[:8], len(stats), time.time() - started)
        except Exception as exc:  # noqa: BLE001
            logger.exception("Diarizzazione %s non riuscita", sid[:8])
            with self._lock:
                self._states[sid] = {"state": "error", "error": str(exc), "progress": 0.0}
