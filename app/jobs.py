"""Job di trascrizione per file audio/video con avanzamento in tempo reale."""

from __future__ import annotations

import gc
import logging
import os
import shutil
import threading
import time
from datetime import datetime
from pathlib import Path
from typing import Any

from . import audio as audio_utils
from . import workspace
from . import paths
from .store import SessionStore, new_id, now_iso
from .transcriber import (
    ModelManager,
    ModelUnavailable,
    TranscriptionCancelled,
    run_transcription,
)

logger = logging.getLogger("sbobina.jobs")

ACTIVE_STATUSES = ("queued", "decoding", "transcribing")


class JobBusy(RuntimeError):
    pass


class FileJob:
    def __init__(
        self,
        *,
        job_id: str,
        session_id: str,
        tmp_path: str,
        filename: str,
        ext: str,
        size: int,
        title: str,
        model: str,
        language: str,
        prompt: str,
        vad_filter: bool,
        created_at: str,
        audio_enhance: str = "balanced",
    ) -> None:
        self.id = job_id
        self.session_id = session_id
        self.tmp_path = tmp_path
        self.filename = filename
        self.ext = ext
        self.size = size
        self.title = title
        self.model = model
        self.language = language
        self.prompt = prompt
        self.vad_filter = vad_filter
        self.created_at = created_at
        self.audio_enhance = audio_enhance
        self.audio_info: dict | None = None
        self.created_ts = time.time()

        self.lock = threading.RLock()
        self.status = "queued"
        self.phase = "queued"
        self.stage = "In attesa…"
        self.progress = 0.0
        self.eta_seconds: float | None = None
        self.speed: float | None = None
        self.duration: float | None = None
        self.detected_language: str | None = None
        self.language_probability: float | None = None
        self.segments: list[dict] = []
        self.error: str | None = None
        self.cancel_requested = False
        self.audio_done = 0.0
        self.started_ts = time.time()
        self.transcribe_started_ts: float | None = None
        self.peaks: list[float] = []
        self.word_count = 0

    def snapshot(self, from_segment: int = 0) -> dict:
        with self.lock:
            from_segment = max(0, int(from_segment or 0))
            segs = [
                {"start": s.get("start", 0), "end": s.get("end", 0), "text": s.get("text", "")}
                for s in self.segments[from_segment:]
            ]
            return {
                "job_id": self.id,
                "session_id": self.session_id,
                "status": self.status,
                "phase": self.phase,
                "stage": self.stage,
                "progress": round(float(self.progress), 4),
                "eta_seconds": None if self.eta_seconds is None else round(float(self.eta_seconds), 1),
                "speed": None if self.speed is None else round(float(self.speed), 2),
                "duration": self.duration,
                "language": self.detected_language or None,
                "language_probability": self.language_probability,
                "model": self.model,
                "audio_enhance": self.audio_enhance,
                "title": self.title,
                "filename": self.filename,
                "size": self.size,
                "segment_count": len(self.segments),
                "segments": segs,
                "error": self.error,
                "word_count": self.word_count,
                "created_at": self.created_at,
            }


class JobManager:
    def __init__(self, models: ModelManager, store: SessionStore) -> None:
        self.models = models
        self.store = store
        self._jobs: dict[str, FileJob] = {}
        self._lock = threading.RLock()

    # ------------------------------------------------------------------
    def has_active(self) -> bool:
        with self._lock:
            return any(j.status in ACTIVE_STATUSES for j in self._jobs.values())

    def active_count(self) -> int:
        with self._lock:
            return sum(1 for j in self._jobs.values() if j.status in ACTIVE_STATUSES)

    def get(self, job_id: str) -> FileJob | None:
        with self._lock:
            return self._jobs.get(job_id)

    def cancel(self, job_id: str) -> FileJob | None:
        job = self.get(job_id)
        if job is None:
            return None
        with job.lock:
            if job.status in ACTIVE_STATUSES:
                job.cancel_requested = True
                job.stage = "Annullamento…"
        return job

    # ------------------------------------------------------------------
    def submit(
        self,
        *,
        tmp_path: str,
        filename: str,
        ext: str,
        size: int,
        title: str,
        model: str,
        language: str,
        prompt: str,
        vad_filter: bool,
        audio_enhance: str = "balanced",
        pdf_tmp_path: str | None = None,
        pdf_name: str | None = None,
        pdf_pages: int | None = None,
        pdf_size: int = 0,
    ) -> FileJob:
        with self._lock:
            if self.has_active():
                raise JobBusy("C'è già una trascrizione in corso. Attendi che finisca.")
            job_id = new_id()
            session_id = new_id()
            job = FileJob(
                job_id=job_id,
                session_id=session_id,
                tmp_path=tmp_path,
                filename=filename,
                ext=ext,
                size=size,
                title=title,
                model=model,
                language=language,
                prompt=prompt,
                vad_filter=vad_filter,
                created_at=now_iso(),
                audio_enhance=audio_enhance,
            )
            self.store.ensure_dir(session_id)
            job.pdf = None
            if pdf_tmp_path and pdf_name:
                dest = self.store.session_dir(session_id) / "source.pdf"
                try:
                    shutil.move(pdf_tmp_path, dest)
                    job.pdf = {
                        "name": pdf_name,
                        "pages": int(pdf_pages or 0),
                        "size": int(pdf_size),
                        "added_at": now_iso(),
                    }
                except Exception:  # noqa: BLE001
                    logger.exception("Impossibile salvare il PDF allegato")
                    job.pdf = None
            self._jobs[job_id] = job
            self._prune_locked()
            thread = threading.Thread(target=self._run, args=(job,), daemon=True, name=f"job-{job_id[:8]}")
            thread.start()
        return job

    def _prune_locked(self) -> None:
        """Mantiene in memoria solo gli ultimi job terminati."""
        if len(self._jobs) <= 40:
            return
        finished = [
            (j.created_ts, jid)
            for jid, j in self._jobs.items()
            if j.status not in ACTIVE_STATUSES
        ]
        finished.sort()
        for _, jid in finished[: max(0, len(self._jobs) - 30)]:
            self._jobs.pop(jid, None)

    # ------------------------------------------------------------------
    def _run(self, job: FileJob) -> None:
        pcm = None
        try:
            with job.lock:
                job.status = "decoding"
                job.phase = "decoding"
                job.stage = "Preparo l'audio…"
                job.started_ts = time.time()
                job.progress = 0.0

            audio_path = self.store.audio_path(job.session_id)

            def decode_progress(frac: float) -> None:
                with job.lock:
                    if not job.cancel_requested:
                        job.progress = round(0.08 * float(frac), 4)

            pcm = audio_utils.decode_audio(job.tmp_path, on_progress=decode_progress)
            duration = float(len(pcm)) / audio_utils.SR

            if job.cancel_requested:
                raise TranscriptionCancelled()

            if job.audio_enhance and job.audio_enhance != "off":
                with job.lock:
                    job.stage = "Miglioro l'audio…"
                pcm, audio_info = audio_utils.enhance_audio(pcm, job.audio_enhance)
                with job.lock:
                    job.audio_info = audio_info
                if job.cancel_requested:
                    raise TranscriptionCancelled()

            with job.lock:
                job.duration = round(duration, 2)
                job.stage = "Normalizzo l'audio…"
            audio_utils.write_wav(audio_path, pcm)

            if job.cancel_requested:
                raise TranscriptionCancelled()

            with job.lock:
                job.stage = "Analizzo la forma d'onda…"
            job.peaks = audio_utils.compute_peaks(pcm)

            try:
                os.remove(job.tmp_path)
            except OSError:
                pass

            if job.cancel_requested:
                raise TranscriptionCancelled()

            with job.lock:
                job.status = "transcribing"
                job.phase = "transcribing"
                job.stage = "Carico il modello…"
                job.progress = 0.08
                job.transcribe_started_ts = time.time()

            def on_segment(seg: dict) -> None:
                with job.lock:
                    job.segments.append(seg)
                    end = float(seg.get("end") or 0.0)
                    job.audio_done = max(job.audio_done, end)
                    frac = min(1.0, job.audio_done / max(duration, 0.01))
                    job.progress = round(0.08 + 0.9 * frac, 4)
                    elapsed = time.time() - (job.transcribe_started_ts or time.time())
                    if elapsed > 0.05 and job.audio_done > 0:
                        job.speed = job.audio_done / elapsed
                        remaining_audio = max(0.0, duration - job.audio_done)
                        job.eta_seconds = remaining_audio / job.speed if job.speed > 0 else None
                    job.stage = "Trascrivo…"
                    job.word_count = sum(len(s.get("words") or []) for s in job.segments)

            def should_cancel() -> bool:
                return job.cancel_requested

            def on_load() -> None:
                with job.lock:
                    job.stage = "Carico il modello…"

            with self.models.acquire(job.model, on_load=on_load) as model:
                _, info = run_transcription(
                    model,
                    pcm,
                    language=job.language,
                    prompt=job.prompt,
                    vad_filter=job.vad_filter,
                    beam_size=5,
                    word_timestamps=True,
                    on_segment=on_segment,
                    should_cancel=should_cancel,
                )

            if job.cancel_requested:
                raise TranscriptionCancelled()

            with job.lock:
                job.stage = "Salvo la sbobina…"
                job.detected_language = getattr(info, "language", None) or None
                try:
                    prob = float(getattr(info, "language_probability", 0.0) or 0.0)
                except (TypeError, ValueError):
                    prob = 0.0
                job.language_probability = round(prob, 3)
                job.word_count = sum(len(s.get("words") or []) for s in job.segments)
                segment_copies = [dict(s) for s in job.segments]
                session = {
                    "id": job.session_id,
                    "title": job.title,
                    "created_at": job.created_at,
                    "updated_at": now_iso(),
                    "duration": round(duration, 2),
                    "language": job.detected_language or "",
                    "language_probability": job.language_probability,
                    "model": job.model,
                    "source": {
                        "kind": "file",
                        "name": job.filename,
                        "ext": job.ext,
                        "size": job.size,
                    },
                    "status": "done",
                    "segments": segment_copies,
                    "peaks": job.peaks,
                    "word_count": job.word_count,
                    "subject": "",
                    "tags": [],
                    "audio_enhance": job.audio_info,
                    "transcribe_seconds": round(
                        max(0.0, time.time() - (job.transcribe_started_ts or time.time())), 1
                    ),
                }
                if getattr(job, "pdf", None):
                    session["pdf"] = job.pdf
                self.store.save(session)
                try:
                    workspace.ensure_notes(self.store, session)
                except Exception:  # noqa: BLE001
                    logger.exception("Creazione documento iniziale fallita")
                job.progress = 1.0
                job.eta_seconds = 0.0
                job.status = "done"
                job.phase = "done"
                job.stage = "Sbobina pronta"
        except TranscriptionCancelled:
            with job.lock:
                job.status = "cancelled"
                job.phase = "cancelled"
                job.stage = "Trascrizione annullata"
                job.error = None
            self._cleanup_session(job.session_id)
        except (audio_utils.AudioDecodeError, ModelUnavailable) as exc:
            logger.warning("Job %s fallito: %s", job.id, exc)
            with job.lock:
                job.status = "error"
                job.phase = "error"
                job.error = str(exc)
                job.stage = "Errore"
            self._cleanup_session(job.session_id)
        except Exception as exc:  # noqa: BLE001
            logger.exception("Errore imprevisto nel job %s", job.id)
            with job.lock:
                job.status = "error"
                job.phase = "error"
                job.error = f"Errore imprevisto durante la trascrizione: {exc}"
                job.stage = "Errore"
            self._cleanup_session(job.session_id)
        finally:
            if pcm is not None:
                del pcm
            try:
                if os.path.exists(job.tmp_path):
                    os.remove(job.tmp_path)
            except OSError:
                pass
            gc.collect()

    def _cleanup_session(self, session_id: str) -> None:
        try:
            d = self.store.session_dir(session_id)
            if d.exists():
                shutil.rmtree(d, ignore_errors=True)
        except Exception:  # noqa: BLE001
            pass

    # ------------------------------------------------------------------
    def snapshot(self, job: FileJob, from_segment: int = 0) -> dict:
        return job.snapshot(from_segment)
