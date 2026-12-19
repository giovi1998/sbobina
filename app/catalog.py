"""Catalogo dei modelli Whisper, ricerca su disco e download opzionale."""

from __future__ import annotations

import logging
import os
import shutil
import threading
import time
from pathlib import Path
from typing import Any

from . import paths

logger = logging.getLogger("sbobina.catalog")

MODEL_SPECS: list[dict[str, Any]] = [
    {
        "id": "tiny",
        "name": "Tiny",
        "size": "75 MB",
        "size_bytes": 78_000_000,
        "speed": "Fulminante",
        "quality": "Bozze rapide",
        "level": 1,
        "description": "Il più veloce. Ideale per appunti veloci o PC poco potenti.",
        "recommended_for": "Appunti veloci",
    },
    {
        "id": "base",
        "name": "Base",
        "size": "141 MB",
        "size_bytes": 147_000_000,
        "speed": "Molto veloce",
        "quality": "Buona",
        "level": 2,
        "description": "Ottimo compromesso per la trascrizione dal vivo in tempo reale.",
        "recommended_for": "Live",
    },
    {
        "id": "small",
        "name": "Small",
        "size": "464 MB",
        "size_bytes": 486_000_000,
        "speed": "Equilibrato",
        "quality": "Ottima",
        "level": 3,
        "description": "Il miglior equilibrio tra precisione e velocità per le lezioni registrate.",
        "recommended_for": "File",
    },
    {
        "id": "medium",
        "name": "Medium",
        "size": "1,46 GB",
        "size_bytes": 1_519_000_000,
        "speed": "Preciso ma più lento",
        "quality": "Massima",
        "level": 4,
        "description": "Massima accuratezza per lezioni difficili o termini tecnici. Richiede più tempo e memoria.",
        "recommended_for": "Massima qualità",
    },
]

MODEL_BY_ID = {m["id"]: m for m in MODEL_SPECS}
_REQUIRED_FILES = ("model.bin", "config.json", "tokenizer.json")


def spec(name: str) -> dict[str, Any]:
    return MODEL_BY_ID[name]


def _is_model_dir(path: Path) -> bool:
    return path.is_dir() and all((path / f).exists() for f in _REQUIRED_FILES)


def _hf_cache_candidates(name: str) -> list[Path]:
    candidates: list[Path] = []
    homes: list[Path] = []
    if os.environ.get("HF_HUB_CACHE"):
        homes.append(Path(os.environ["HF_HUB_CACHE"]))
    if os.environ.get("HF_HOME"):
        homes.append(Path(os.environ["HF_HOME"]) / "hub")
    homes.append(Path.home() / ".cache" / "huggingface" / "hub")
    try:
        import huggingface_hub.constants as hc

        homes.append(Path(hc.HF_HUB_CACHE))
    except Exception:
        pass
    for home in homes:
        try:
            repo_dir = home / f"models--Systran--faster-whisper-{name}" / "snapshots"
            if repo_dir.is_dir():
                candidates.extend(sorted(repo_dir.iterdir(), reverse=True))
        except OSError:
            continue
    return candidates


def model_candidates(name: str) -> list[Path]:
    candidates: list[Path] = []
    candidates.append(paths.models_dir() / name)
    candidates.append(paths.models_dir() / f"faster-whisper-{name}")
    # Risorse incluse nel bundle (_MEIPASS/models)
    try:
        candidates.append(paths.resources_dir() / "models" / name)
    except Exception:
        pass
    candidates.extend(_hf_cache_candidates(name))
    return candidates


def find_model_path(name: str) -> Path | None:
    for candidate in model_candidates(name):
        try:
            if _is_model_dir(candidate):
                return candidate
        except OSError:
            continue
    return None


def model_status(name: str, loaded_name: str | None = None) -> dict[str, Any]:
    info = dict(MODEL_BY_ID[name])
    path = find_model_path(name)
    info["available"] = path is not None
    info["loaded"] = loaded_name == name
    info["path"] = str(path) if path else None
    return info


def all_status(loaded_name: str | None = None) -> list[dict[str, Any]]:
    return [model_status(m["id"], loaded_name) for m in MODEL_SPECS]


def download_dir(name: str) -> Path:
    base = paths.models_dir()
    try:
        base.mkdir(parents=True, exist_ok=True)
        probe = base / f".write-test-{os.getpid()}"
        probe.write_text("ok", encoding="utf-8")
        probe.unlink(missing_ok=True)
    except OSError:
        # Fallback in una cartella utente scrivibile.
        base = paths.data_dir() / "models"
        base.mkdir(parents=True, exist_ok=True)
    return base / name


class DownloadManager:
    """Download (opzionale) dei modelli non inclusi nel pacchetto."""

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._states: dict[str, dict[str, Any]] = {}

    def snapshot(self) -> dict[str, dict[str, Any]]:
        with self._lock:
            return {k: dict(v) for k, v in self._states.items()}

    def state(self, name: str) -> dict[str, Any]:
        with self._lock:
            return dict(self._states.get(name, {"status": "idle", "progress": 0.0}))

    def start(self, name: str) -> dict[str, Any]:
        if name not in MODEL_BY_ID:
            raise KeyError(name)
        if find_model_path(name) is not None:
            return {"status": "done", "progress": 1.0}
        with self._lock:
            cur = self._states.get(name)
            if cur and cur.get("status") == "downloading":
                return dict(cur)
            self._states[name] = {
                "status": "downloading",
                "progress": 0.0,
                "error": None,
                "started_at": time.time(),
            }
        thread = threading.Thread(target=self._run, args=(name,), daemon=True, name=f"download-{name}")
        thread.start()
        return self.state(name)

    def _run(self, name: str) -> None:
        target = download_dir(name)
        spec_ = MODEL_BY_ID[name]
        expected = float(spec_["size_bytes"])
        stop = threading.Event()

        def monitor() -> None:
            while not stop.wait(1.0):
                total = 0
                try:
                    for root, _dirs, files in os.walk(target):
                        for f in files:
                            try:
                                total += os.path.getsize(os.path.join(root, f))
                            except OSError:
                                pass
                except OSError:
                    pass
                progress = min(0.98, total / expected) if expected else 0.0
                with self._lock:
                    state = self._states.get(name)
                    if state and state.get("status") == "downloading":
                        state["progress"] = round(max(state.get("progress", 0.0), progress), 3)
                        state["downloaded_mb"] = round(total / 1_000_000, 1)

        monitor_thread = threading.Thread(target=monitor, daemon=True)
        monitor_thread.start()
        try:
            from huggingface_hub import snapshot_download

            snapshot_download(
                repo_id=spec_.get("repo", f"Systran/faster-whisper-{name}"),
                local_dir=str(target),
                allow_patterns=["config.json", "model.bin", "tokenizer.json", "vocabulary.txt"],
            )
            stop.set()
            monitor_thread.join(timeout=2)
            if find_model_path(name) is None:
                raise RuntimeError("Download completato ma il modello non è utilizzabile.")
            with self._lock:
                self._states[name] = {"status": "done", "progress": 1.0, "error": None}
        except Exception as exc:  # noqa: BLE001
            stop.set()
            logger.exception("Download modello %s fallito", name)
            with self._lock:
                self._states[name] = {
                    "status": "error",
                    "progress": 0.0,
                    "error": str(exc)[:400],
                }

    def cleanup_partial(self) -> None:
        pass


def disk_usage_snapshot() -> dict[str, Any]:
    try:
        total, used, free = shutil.disk_usage(paths.data_dir())
        return {"total": total, "used": used, "free": free}
    except OSError:
        return {"total": 0, "used": 0, "free": 0}
