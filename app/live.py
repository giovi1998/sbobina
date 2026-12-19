"""Trascrizione dal vivo: microfono → chunk → testo (semi tempo reale).

Il flusso è completamente locale:
  * sounddevice cattura blocchi da 100 ms a 16 kHz mono;
  * un rilevatore energetico adattivo segna inizio/fine delle frasi;
  * i blocchi di parlato vengono inviati a faster-whisper (prima come
    anteprima ``interim``, poi come segmento definitivo);
  * l'audio viene scritto in WAV, quindi alla fine la sessione è identica a
    una sbobina da file (riproduzione sincronizzata parola per parola).
"""

from __future__ import annotations

import gc
import logging
import queue
import shutil
import threading
import time
import wave
from collections import deque
from datetime import datetime
from typing import Any, Callable

import numpy as np

from . import audio as audio_utils
from . import workspace
from .store import SessionStore, new_id, now_iso
from .transcriber import ModelManager, normalize_language, run_transcription

logger = logging.getLogger("sbobina.live")

SR = 16000
BLOCK = 1600  # 100 ms
PRE_ROLL_BLOCKS = 3  # 300 ms di pre-roll
SILENCE_BLOCKS = 7  # 700 ms di silenzio → chiude la frase
MAX_CHUNK_BLOCKS = 150  # 15 s: limite massimo di un blocco
INTERIM_EVERY_BLOCKS = 10  # ~1 s tra un'anteprima e l'altra

ACTIVE_STATUSES = ("recording", "paused", "stopping")
TERMINAL_STATUSES = ("done", "error", "cancelled")


class LiveError(RuntimeError):
    pass


class LiveRecording:
    def __init__(
        self,
        *,
        rec_id: str,
        title: str,
        model: str,
        language: str,
        prompt: str,
        interim_enabled: bool,
        device: int | None,
        created_at: str,
        wav_path: str,
    ) -> None:
        self.id = rec_id
        self.session_id = rec_id
        self.title = title
        self.model = model
        self.language = language
        self.prompt = prompt
        self.interim_enabled = bool(interim_enabled)
        self.device = device
        self.device_name = ""
        self.created_at = created_at
        self.wav_path = wav_path

        self.lock = threading.RLock()
        self.cv = threading.Condition(self.lock)
        self.queue: "queue.Queue[Any]" = queue.Queue()
        self.final_q: deque[dict] = deque()
        self.interim_req: dict | None = None

        self.status = "starting"
        self.paused = False
        self.audio_finished = False
        self.stream: Any = None
        self.stream_closed = False
        self.stream_started_at: float | None = None
        self.finished_ts: float | None = None

        self.elapsed = 0.0
        self.level = 0.0
        self.levels: deque[float] = deque(maxlen=90)
        self.segments: list[dict] = []
        self.interim_text = ""
        self.interim_seq: int | None = None
        self.active_seq: int | None = None
        self.next_seq = 0
        self.word_count = 0
        self.error: str | None = None
        self.detected_language: str | None = language if language != "auto" else None
        self.language_probability: float | None = None
        self.loading_model = False
        self.inference_seconds = 0.0

    def snapshot(self, from_segment: int = 0) -> dict:
        with self.lock:
            from_segment = max(0, int(from_segment or 0))
            segs = self.segments[from_segment:]
            return {
                "id": self.id,
                "status": self.status,
                "paused": self.status == "paused",
                "elapsed": round(float(self.elapsed), 2),
                "level": round(float(self.level), 4),
                "levels": [round(float(v), 3) for v in self.levels],
                "interim": self.interim_text if self.status in ("recording", "paused") else "",
                "segments": segs,
                "segment_count": len(self.segments),
                "word_count": self.word_count,
                "error": self.error,
                "session_id": self.id if self.status == "done" else None,
                "title": self.title,
                "model": self.model,
                "language": self.language,
                "detected_language": self.detected_language,
                "language_probability": self.language_probability,
                "created_at": self.created_at,
                "interim_enabled": self.interim_enabled,
                "audio_device_name": self.device_name,
                "loading_model": self.loading_model,
                "inference_seconds": round(self.inference_seconds, 1),
            }


def _shift_segment(seg: dict, offset: float) -> dict:
    words = []
    for w in seg.get("words") or []:
        words.append(
            {
                "start": round(float(w.get("start", 0.0)) + offset, 2),
                "end": round(float(w.get("end", 0.0)) + offset, 2),
                "text": w.get("text", ""),
                "probability": w.get("probability", 0.0),
            }
        )
    return {
        "start": round(float(seg.get("start", 0.0)) + offset, 2),
        "end": round(float(seg.get("end", 0.0)) + offset, 2),
        "text": seg.get("text", ""),
        "words": words,
    }


class LiveManager:
    def __init__(self, models: ModelManager, store: SessionStore) -> None:
        self.models = models
        self.store = store
        self._lock = threading.RLock()
        self._current: LiveRecording | None = None
        self._all: dict[str, LiveRecording] = {}

    # ------------------------------------------------------------------
    def get(self, rec_id: str) -> LiveRecording | None:
        with self._lock:
            return self._all.get(rec_id)

    def has_active(self) -> bool:
        with self._lock:
            rec = self._current
            return rec is not None and rec.status in ACTIVE_STATUSES

    def active_snapshot(self) -> dict | None:
        with self._lock:
            rec = self._current
            if rec is not None and rec.status in ACTIVE_STATUSES:
                return rec.snapshot()
        return None

    def state(self, rec_id: str, from_segment: int = 0) -> dict | None:
        rec = self.get(rec_id)
        if rec is None:
            return None
        return rec.snapshot(from_segment)

    # ------------------------------------------------------------------
    def start(
        self,
        *,
        title: str,
        device: int | None,
        language: str,
        model: str,
        prompt: str,
        interim_enabled: bool = True,
        stream_factory: Callable[[LiveRecording, Callable[[np.ndarray], None]], Any] | None = None,
    ) -> LiveRecording:
        with self._lock:
            if self.has_active():
                raise LiveError("C'è già una registrazione dal vivo in corso.")
            if not self.models.is_available(model):
                raise LiveError(
                    f"Il modello «{model}» non è disponibile. Scaricalo dalle Impostazioni o scegli un altro modello."
                )
            rec_id = new_id()
            created_at = now_iso()
            self.store.ensure_dir(rec_id)
            wav_path = str(self.store.session_dir(rec_id) / "audio.wav")
            rec = LiveRecording(
                rec_id=rec_id,
                title=title,
                model=model,
                language=language,
                prompt=prompt,
                interim_enabled=interim_enabled,
                device=device,
                created_at=created_at,
                wav_path=wav_path,
            )
            self._all[rec_id] = rec
            self._current = rec
            try:
                self._start_capture(rec, stream_factory)
            except Exception as exc:  # noqa: BLE001
                logger.exception("Avvio del microfono fallito")
                self._all.pop(rec_id, None)
                self._current = None
                shutil.rmtree(self.store.session_dir(rec_id), ignore_errors=True)
                raise LiveError(f"Non riesco ad avviare il microfono: {exc}") from exc

            rec.status = "recording"
            rec.stream_started_at = time.time()
            threading.Thread(target=self._audio_worker, args=(rec,), daemon=True, name="live-audio").start()
            threading.Thread(target=self._infer_worker, args=(rec,), daemon=True, name="live-infer").start()
            return rec

    def _start_capture(self, rec: LiveRecording, stream_factory) -> None:
        def feed(block: np.ndarray) -> None:
            try:
                rec.queue.put(np.asarray(block, dtype=np.float32).reshape(-1))
            except Exception:  # noqa: BLE001
                pass

        if stream_factory is not None:
            stream = stream_factory(rec, feed)
            rec.stream = stream
            stream.start()
            return

        try:
            import sounddevice as sd
        except Exception as exc:  # noqa: BLE001
            raise LiveError(f"Libreria audio non disponibile: {exc}") from exc

        def callback(indata, frames, time_info, status) -> None:  # noqa: ANN001
            if status:
                # overflow o problemi del driver: li registriamo soltanto
                logger.debug("sounddevice status: %s", status)
            try:
                feed(indata[:, 0].copy())
            except Exception:  # noqa: BLE001
                pass

        try:
            if rec.device is None:
                dev_info = sd.query_devices(kind="input")
            else:
                dev_info = sd.query_devices(rec.device)
            rec.device_name = str(dev_info.get("name", "")) if isinstance(dev_info, dict) else ""
        except Exception:  # noqa: BLE001
            rec.device_name = ""

        stream = sd.InputStream(
            samplerate=SR,
            channels=1,
            dtype="float32",
            blocksize=BLOCK,
            device=rec.device,
            callback=callback,
        )
        rec.stream = stream
        stream.start()

    # ------------------------------------------------------------------
    def pause(self, rec_id: str) -> dict | None:
        rec = self.get(rec_id)
        if rec is None:
            return None
        with rec.lock:
            if rec.status == "recording":
                rec.paused = True
                rec.status = "paused"
                rec.level = 0.0
        return rec.snapshot()

    def resume(self, rec_id: str) -> dict | None:
        rec = self.get(rec_id)
        if rec is None:
            return None
        with rec.lock:
            if rec.status == "paused":
                rec.paused = False
                rec.status = "recording"
        return rec.snapshot()

    def stop(self, rec_id: str) -> dict | None:
        rec = self.get(rec_id)
        if rec is None:
            return None
        with rec.lock:
            if rec.status not in ("recording", "paused"):
                return rec.snapshot()
            rec.status = "stopping"
            rec.level = 0.0
        self._close_stream(rec)
        rec.queue.put(None)
        with rec.cv:
            rec.cv.notify_all()
        return rec.snapshot()

    # ------------------------------------------------------------------
    def _close_stream(self, rec: LiveRecording) -> None:
        with rec.lock:
            stream = rec.stream
            if stream is None or rec.stream_closed:
                return
            rec.stream_closed = True
        try:
            stream.stop()
        except Exception:  # noqa: BLE001
            pass
        try:
            stream.close()
        except Exception:  # noqa: BLE001
            pass

    # ------------------------------------------------------------------
    def _audio_worker(self, rec: LiveRecording) -> None:
        noise_floor = 0.008
        pre_roll: deque[tuple[int, np.ndarray, float]] = deque(maxlen=PRE_ROLL_BLOCKS)
        chunk: list[tuple[int, np.ndarray, float]] = []
        speech_blocks = 0
        silence_run = 0
        chunk_seq: int | None = None
        blocks_since_interim = 0
        processed = 0

        try:
            with wave.open(rec.wav_path, "wb") as wav:
                wav.setnchannels(1)
                wav.setsampwidth(2)
                wav.setframerate(SR)

                def finalize(trim: bool = True) -> None:
                    nonlocal chunk, speech_blocks, silence_run, chunk_seq, blocks_since_interim, pre_roll
                    if chunk and speech_blocks >= 1 and chunk_seq is not None:
                        end = len(chunk)
                        if trim and silence_run > 0:
                            end = max(1, end - silence_run)
                        part = chunk[:end]
                        audio = np.concatenate([b for (_, b, _) in part]).astype(np.float32, copy=False)
                        task = {"seq": chunk_seq, "audio": audio, "start": part[0][0] / SR}
                        with rec.cv:
                            rec.final_q.append(task)
                            if rec.interim_seq == chunk_seq:
                                rec.interim_text = ""
                                rec.interim_seq = None
                            if rec.active_seq == chunk_seq:
                                rec.active_seq = None
                            rec.cv.notify_all()
                        if trim and silence_run > 0:
                            pre_roll = deque(chunk[end:], maxlen=PRE_ROLL_BLOCKS)
                    chunk = []
                    speech_blocks = 0
                    silence_run = 0
                    chunk_seq = None
                    blocks_since_interim = 0

                while True:
                    block = rec.queue.get()
                    if block is None:
                        break
                    with rec.lock:
                        paused = rec.paused
                        status = rec.status
                    if status in ("error",):
                        break
                    if paused:
                        if chunk:
                            finalize(trim=True)
                        pre_roll.clear()
                        continue

                    block = np.asarray(block, dtype=np.float32).reshape(-1)
                    if block.size == 0:
                        continue
                    pcm16 = (np.clip(block, -1.0, 1.0) * 32767.0).astype("<i2")
                    wav.writeframes(pcm16.tobytes())
                    offset = processed
                    processed += len(block)
                    rms = float(np.sqrt(np.mean(np.square(block, dtype=np.float64))))

                    with rec.lock:
                        rec.elapsed = processed / float(SR)
                        lvl = min(1.0, max(0.0, rms * 8.0))
                        rec.level = lvl
                        rec.levels.append(lvl)

                    threshold = max(0.0055, noise_floor * 2.2)
                    is_speech = rms > threshold

                    if speech_blocks == 0:
                        if not is_speech:
                            if rms < 0.05:
                                noise_floor = 0.96 * noise_floor + 0.04 * max(rms, 0.0005)
                            pre_roll.append((offset, block, rms))
                            continue
                        # inizio nuova frase: parte dal pre-roll
                        with rec.cv:
                            rec.next_seq += 1
                            seq = rec.next_seq
                            rec.active_seq = seq
                            rec.interim_text = ""
                            rec.interim_seq = None
                        chunk_seq = seq
                        chunk = list(pre_roll) + [(offset, block, rms)]
                        pre_roll.clear()
                        speech_blocks = 1
                        silence_run = 0
                        blocks_since_interim = 0
                    else:
                        chunk.append((offset, block, rms))
                        if is_speech:
                            speech_blocks += 1
                            silence_run = 0
                        else:
                            silence_run += 1

                    if silence_run >= SILENCE_BLOCKS:
                        if speech_blocks >= 2:
                            finalize(trim=True)
                        else:
                            # rumore isolato: scarta il blocco
                            pre_roll = deque(chunk[-PRE_ROLL_BLOCKS:], maxlen=PRE_ROLL_BLOCKS)
                            chunk = []
                            speech_blocks = 0
                            silence_run = 0
                            chunk_seq = None
                            blocks_since_interim = 0
                            with rec.lock:
                                rec.active_seq = None
                                rec.interim_text = ""
                                rec.interim_seq = None
                        continue

                    if len(chunk) >= MAX_CHUNK_BLOCKS and speech_blocks >= 2:
                        finalize(trim=False)
                        continue

                    blocks_since_interim += 1
                    if (
                        rec.interim_enabled
                        and speech_blocks >= 2
                        and blocks_since_interim >= INTERIM_EVERY_BLOCKS
                        and len(chunk) >= 10
                    ):
                        snapshot = np.concatenate([b for (_, b, _) in chunk]).astype(np.float32, copy=False)
                        with rec.cv:
                            if rec.active_seq == chunk_seq and rec.status in ("recording",):
                                rec.interim_req = {
                                    "seq": chunk_seq,
                                    "audio": snapshot,
                                    "start": chunk[0][0] / SR,
                                }
                                rec.cv.notify_all()
                        blocks_since_interim = 0

                finalize(trim=True)
        except Exception as exc:  # noqa: BLE001
            logger.exception("Errore nel thread di acquisizione live")
            with rec.lock:
                rec.error = f"Errore durante la registrazione: {exc}"
                rec.status = "error"
        finally:
            try:
                pass
            except Exception:  # noqa: BLE001
                pass
            self._close_stream(rec)
            with rec.cv:
                rec.audio_finished = True
                rec.cv.notify_all()

    # ------------------------------------------------------------------
    def _infer_worker(self, rec: LiveRecording) -> None:
        try:
            while True:
                kind = None
                task = None
                with rec.cv:
                    while not rec.final_q and rec.interim_req is None and not rec.audio_finished:
                        rec.cv.wait()
                    if rec.final_q:
                        task = rec.final_q.popleft()
                        kind = "final"
                    elif rec.interim_req is not None:
                        task = rec.interim_req
                        rec.interim_req = None
                        kind = "interim"
                        if rec.active_seq != task["seq"]:
                            continue
                    elif rec.audio_finished:
                        break
                with rec.lock:
                    status = rec.status
                    rec.loading_model = False
                if status == "error":
                    break
                if kind == "final":
                    self._transcribe_final(rec, task)
                elif kind == "interim":
                    self._transcribe_interim(rec, task)
        except Exception as exc:  # noqa: BLE001
            logger.exception("Errore nel thread di trascrizione live")
            with rec.lock:
                rec.error = f"Errore durante la trascrizione dal vivo: {exc}"
                rec.status = "error"
            self._close_stream(rec)
            try:
                rec.queue.put(None)
            except Exception:  # noqa: BLE001
                pass
            with rec.cv:
                rec.audio_finished = True
                rec.cv.notify_all()
            return

        with rec.lock:
            final_status = rec.status
            failed = rec.error is not None and final_status == "error"
        if failed:
            return

        # Tutti i segmenti definitivi sono stati trascritti: salva la sessione.
        try:
            self._complete(rec)
        except Exception as exc:  # noqa: BLE001
            logger.exception("Salvataggio della sessione live fallito")
            with rec.lock:
                rec.error = f"Non riesco a salvare la registrazione: {exc}"
                rec.status = "error"

    # ------------------------------------------------------------------
    def _language_for(self, rec: LiveRecording) -> str | None:
        with rec.lock:
            if rec.detected_language:
                return rec.detected_language
            return normalize_language(rec.language)

    def _model_on_load(self, rec: LiveRecording):
        def on_load() -> None:
            with rec.lock:
                rec.loading_model = True
        return on_load

    def _transcribe_final(self, rec: LiveRecording, task: dict) -> None:
        start_ts = time.time()
        lang = self._language_for(rec)
        seq = task["seq"]
        with rec.lock:
            rec.loading_model = True
        with self.models.acquire(rec.model, on_load=self._model_on_load(rec)) as model:
            with rec.lock:
                rec.loading_model = False
            segments, info = run_transcription(
                model,
                task["audio"],
                language=lang,
                prompt=rec.prompt,
                vad_filter=True,
                beam_size=5,
                word_timestamps=True,
            )
        shifted = [_shift_segment(s, float(task["start"])) for s in segments]
        with rec.lock:
            rec.inference_seconds += time.time() - start_ts
            rec.segments.extend(shifted)
            rec.word_count = sum(len(s.get("words") or []) for s in rec.segments)
            if info is not None and getattr(info, "language", None):
                if not rec.detected_language:
                    rec.detected_language = info.language
                    try:
                        rec.language_probability = round(float(info.language_probability), 3)
                    except (TypeError, ValueError):
                        pass
            if rec.interim_seq == seq:
                rec.interim_text = ""
                rec.interim_seq = None
            rec.cv.notify_all()

    def _transcribe_interim(self, rec: LiveRecording, task: dict) -> None:
        seq = task["seq"]
        with rec.lock:
            if rec.active_seq != seq or rec.status != "recording":
                return
        lang = self._language_for(rec)
        with rec.lock:
            rec.loading_model = True
        with self.models.acquire(rec.model, on_load=self._model_on_load(rec)) as model:
            with rec.lock:
                rec.loading_model = False
            segments, _info = run_transcription(
                model,
                task["audio"],
                language=lang,
                prompt=rec.prompt,
                # niente VAD qui: l'anteprima deve essere rapida e comparire subito
                vad_filter=False,
                beam_size=1,
                word_timestamps=False,
                without_timestamps=True,
                temperature=0.0,
            )
        text = " ".join((s.get("text") or "").strip() for s in segments).strip()
        with rec.lock:
            if rec.active_seq == seq and rec.status == "recording" and text:
                rec.interim_text = text
                rec.interim_seq = seq
        logger.debug("interim seq=%s chars=%s applied=%s", seq, len(text), bool(text))

    # ------------------------------------------------------------------
    def _complete(self, rec: LiveRecording) -> None:
        with rec.lock:
            if rec.status == "done":
                return
            segments = list(rec.segments)
        try:
            info = audio_utils.wav_info(rec.wav_path)
            duration = float(info["duration"])
            peaks = audio_utils.peaks_from_wav(rec.wav_path)
        except Exception:  # noqa: BLE001
            duration = float(rec.elapsed)
            peaks = []

        # limita le code oltre la durata reale
        cleaned: list[dict] = []
        for seg in segments:
            text = (seg.get("text") or "").strip()
            if not text:
                continue
            s = dict(seg)
            s["start"] = min(max(0.0, float(s.get("start", 0.0))), duration)
            s["end"] = min(max(s["start"], float(s.get("end", s["start"]))), duration)
            cleaned.append(s)

        with rec.lock:
            language = rec.detected_language or (rec.language if rec.language != "auto" else "")
            session = {
                "id": rec.id,
                "title": rec.title,
                "created_at": rec.created_at,
                "updated_at": now_iso(),
                "duration": round(duration, 2),
                "language": language,
                "language_probability": rec.language_probability,
                "model": rec.model,
                "source": {
                    "kind": "live",
                    "name": rec.device_name or "Microfono",
                    "ext": "wav",
                    "size": None,
                },
                "status": "done",
                "segments": cleaned,
                "peaks": peaks,
                "word_count": sum(len(s.get("words") or []) for s in cleaned),
                "subject": "",
                "tags": [],
                "transcribe_seconds": round(rec.inference_seconds, 1),
            }
            self.store.save(session)
            try:
                workspace.ensure_notes(self.store, session)
            except Exception:  # noqa: BLE001
                logger.exception("Creazione documento iniziale (live) fallita")
            rec.segments = cleaned
            rec.word_count = session["word_count"]
            rec.elapsed = duration
            rec.status = "done"
            rec.session_id = rec.id
            rec.finished_ts = time.time()
            rec.level = 0.0
            rec.interim_text = ""
            rec.cv.notify_all()

    # ------------------------------------------------------------------
    def shutdown(self, timeout: float = 15.0) -> None:
        """Chiude in modo ordinato una registrazione attiva (chiusura app)."""
        with self._lock:
            rec = self._current
        if rec is None:
            return
        if rec.status in ("recording", "paused"):
            self.stop(rec.id)
        deadline = time.time() + timeout
        while time.time() < deadline:
            with rec.lock:
                if rec.status in TERMINAL_STATUSES:
                    break
            time.sleep(0.1)

    def cleanup_stale(self) -> None:
        """All'avvio elimina eventuali registrazioni live rimaste a metà."""
        self.store.cleanup_partial()
        gc.collect()


class WavFileStream:
    """Sorgente audio simulata (solo test): riproduce un WAV come se fosse un microfono."""

    def __init__(
        self,
        rec: LiveRecording,
        feed: Callable[[np.ndarray], None],
        wav_path: str,
        speed: float = 1.0,
        on_end: Callable[[], None] | None = None,
    ) -> None:
        self.rec = rec
        self.feed = feed
        self.wav_path = wav_path
        self.speed = max(0.1, float(speed))
        self.on_end = on_end
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None

    def start(self) -> None:
        self._thread = threading.Thread(target=self._run, daemon=True, name="fake-mic")
        self._thread.start()

    def _run(self) -> None:
        pcm = audio_utils.read_wav_pcm(self.wav_path)
        interval = (BLOCK / float(SR)) / self.speed
        for i in range(0, len(pcm), BLOCK):
            if self._stop.is_set():
                return
            self.feed(pcm[i : i + BLOCK].copy())
            self._stop.wait(interval)
        if not self._stop.is_set():
            self._stop.wait(0.35)
            if not self._stop.is_set() and self.on_end is not None:
                try:
                    self.on_end()
                except Exception:  # noqa: BLE001
                    pass

    def stop(self) -> None:
        self._stop.set()

    def close(self) -> None:
        self._stop.set()
        if self._thread is not None and self._thread is not threading.current_thread():
            self._thread.join(timeout=1.0)


def make_wav_stream_factory(wav_path: str, speed: float, on_end: Callable[[], None]):
    def factory(rec: LiveRecording, feed: Callable[[np.ndarray], None]) -> WavFileStream:
        return WavFileStream(rec, feed, wav_path, speed=speed, on_end=on_end)

    return factory
