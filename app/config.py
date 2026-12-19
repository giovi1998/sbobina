"""Impostazioni persistite dall'utente."""

from __future__ import annotations

import copy
import json
import os
import threading
from pathlib import Path
from typing import Any

from . import paths

LANGUAGES: list[tuple[str, str]] = [
    ("auto", "Rileva automaticamente"),
    ("it", "Italiano"),
    ("en", "Inglese"),
    ("fr", "Francese"),
    ("de", "Tedesco"),
    ("es", "Spagnolo"),
    ("pt", "Portoghese"),
    ("nl", "Olandese"),
    ("ro", "Rumeno"),
    ("pl", "Polacco"),
    ("ru", "Russo"),
    ("uk", "Ucraino"),
    ("ar", "Arabo"),
    ("zh", "Cinese"),
    ("ja", "Giapponese"),
    ("ko", "Coreano"),
    ("hi", "Hindi"),
    ("tr", "Turco"),
    ("el", "Greco"),
    ("sv", "Svedese"),
    ("cs", "Ceco"),
    ("hu", "Ungherese"),
    ("da", "Danese"),
    ("fi", "Finlandese"),
    ("no", "Norvegese"),
    ("bg", "Bulgaro"),
    ("hr", "Croato"),
    ("sr", "Serbo"),
    ("sk", "Slovacco"),
    ("sl", "Sloveno"),
    ("ca", "Catalano"),
    ("he", "Ebraico"),
    ("fa", "Persiano"),
    ("id", "Indonesiano"),
    ("vi", "Vietnamita"),
    ("th", "Thailandese"),
]

LANGUAGE_NAMES = dict(LANGUAGES)

DEFAULTS: dict[str, Any] = {
    "file_model": "small",
    "live_model": "base",
    "language": "it",
    "initial_prompt": "",
    "vad_filter": True,
    "audio_enhance": "balanced",
    "audio_device": None,
    "theme": "light",
    "auto_scroll": True,
    "live_interim": True,
    "playback_rate": 1.0,
}

_VALID_MODELS = {"tiny", "base", "small", "medium"}
_VALID_THEMES = {"light", "dark", "system"}


class SettingsError(ValueError):
    pass


def _validate(key: str, value: Any) -> Any:
    if key in ("file_model", "live_model"):
        if value not in _VALID_MODELS:
            raise SettingsError(f"Modello sconosciuto: {value!r}")
        return value
    if key == "language":
        if value == "it":
            return "it"
        raise SettingsError("Per ora Sbobina supporta solo la lingua italiana")
    if key == "initial_prompt":
        if not isinstance(value, str):
            raise SettingsError("initial_prompt deve essere testo")
        return value.strip()[:2000]
    if key in ("vad_filter", "auto_scroll", "live_interim"):
        if not isinstance(value, bool):
            raise SettingsError(f"{key} deve essere booleano")
        return value
    if key == "audio_enhance":
        if value not in ("off", "light", "balanced", "strong"):
            raise SettingsError("Modalità di miglioramento audio non valida")
        return value
    if key == "audio_device":
        if value in (None, "", "default"):
            return None
        try:
            return int(value)
        except (TypeError, ValueError) as exc:
            raise SettingsError("Dispositivo audio non valido") from exc
    if key == "theme":
        if value not in _VALID_THEMES:
            raise SettingsError("Tema non valido")
        return value
    if key == "playback_rate":
        try:
            rate = float(value)
        except (TypeError, ValueError) as exc:
            raise SettingsError("Velocità di riproduzione non valida") from exc
        if not 0.5 <= rate <= 3.0:
            raise SettingsError("La velocità deve essere tra 0,5 e 3")
        return round(rate, 2)
    raise SettingsError(f"Impostazione sconosciuta: {key!r}")


class SettingsStore:
    """Legge/scrive settings.json in modo atomico e thread-safe."""

    def __init__(self) -> None:
        self._lock = threading.RLock()

    def _file(self) -> Path:
        return paths.data_dir() / "settings.json"

    def load(self) -> dict[str, Any]:
        with self._lock:
            data = copy.deepcopy(DEFAULTS)
            try:
                raw = json.loads(self._file().read_text(encoding="utf-8"))
                if isinstance(raw, dict):
                    for key, value in raw.items():
                        if key in DEFAULTS:
                            try:
                                data[key] = _validate(key, value)
                            except SettingsError:
                                pass
            except FileNotFoundError:
                pass
            except Exception:
                # Un file corrotto non deve impedire l'avvio.
                pass
            return data

    def update(self, changes: dict[str, Any]) -> dict[str, Any]:
        if not isinstance(changes, dict):
            raise SettingsError("Payload non valido")
        changes = {k: v for k, v in changes.items() if k in DEFAULTS}
        clean: dict[str, Any] = {}
        for key, value in changes.items():
            clean[key] = _validate(key, value)
        with self._lock:
            data = self.load()
            data.update(clean)
            _atomic_write_json(self._file(), data)
            return data


def _atomic_write_json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + f".{os.getpid()}.tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, path)
