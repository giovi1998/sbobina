"""Percorsi dell'applicazione (sviluppo e pacchetto PyInstaller)."""

from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path


def is_frozen() -> bool:
    return bool(getattr(sys, "frozen", False))


def _bundle_root() -> Path:
    """Cartella che contiene le risorse incluse nel pacchetto."""
    if is_frozen():
        return Path(getattr(sys, "_MEIPASS", Path(sys.executable).resolve().parent))
    return Path(__file__).resolve().parent.parent


def app_dir() -> Path:
    """Cartella dell'eseguibile (o del progetto in sviluppo)."""
    if is_frozen():
        return Path(sys.executable).resolve().parent
    return _bundle_root()


def static_dir() -> Path:
    if is_frozen():
        return _bundle_root() / "static"
    return Path(__file__).resolve().parent / "static"


def resources_dir() -> Path:
    return _bundle_root()


def models_dir() -> Path:
    """Cartella modelli scrivibile (accanto all'exe in versione pacchettizzata)."""
    env = os.environ.get("SBOBBINATRICE_MODELS")
    if env:
        return Path(env)
    return app_dir() / "models"


def data_dir() -> Path:
    """Cartella dati utente: impostazioni, sessione, registrazioni."""
    env = os.environ.get("SBOBBINATRICE_DATA")
    if env:
        base = Path(env)
    elif is_frozen():
        local = os.environ.get("LOCALAPPDATA") or str(Path.home() / "AppData" / "Local")
        base = Path(local) / "Sbobbinatrice"
    else:
        base = Path(__file__).resolve().parent.parent / "data-dev"
    base.mkdir(parents=True, exist_ok=True)
    for sub in ("sessions", "tmp", "logs"):
        (base / sub).mkdir(parents=True, exist_ok=True)
    return base


def sessions_dir() -> Path:
    p = data_dir() / "sessions"
    p.mkdir(parents=True, exist_ok=True)
    return p


def tmp_dir() -> Path:
    p = data_dir() / "tmp"
    p.mkdir(parents=True, exist_ok=True)
    return p


def logs_dir() -> Path:
    p = data_dir() / "logs"
    p.mkdir(parents=True, exist_ok=True)
    return p


def log_file() -> Path:
    return logs_dir() / "sbobina.log"


def system_temp_dir(prefix: str = "sbobina-") -> Path:
    return Path(tempfile.mkdtemp(prefix=prefix))
