"""Confronto audio ↔ dispensa di una sessione: dati per la UI e file scaricabili.

I file del confronto stanno in ``sessions/<sid>/confronto/``. Il modulo non
scrive nulla a runtime: espone elenco, metadati e percorsi sicuri al server.
"""
from __future__ import annotations

import json
from pathlib import Path

DIR_NAME = "confronto"

# (chiave stabile, nome file nella cartella, etichetta, descrizione, media type)
FILE_SPECS = [
    ("dispensa_annotata", "dispensa_annotata.pdf", "Dispensa annotata (PDF)",
     "Pagine originali + pagine verdi «Dall'ascolto» e riquadri arancio. Pronta da inviare.", "application/pdf"),
    ("dispensa_audio_html", "dispensa_con_audio.html", "Dispensa con audio (HTML)",
     "Pagine della dispensa + audio incorporato: tasti ▶ per ogni argomento. Si apre nel browser, anche offline.", "text/html; charset=utf-8"),
    ("audio_mp3", "audio_lezione.mp3", "Audio lezione (MP3)",
     "La lezione completa in MP3 (48 kbps), pronta da ascoltare o condividere.", "audio/mpeg"),
    ("bundle_zip", "confronto_completo.zip", "Confronto completo (ZIP)",
     "Tutti i file del confronto in un unico archivio da allegare.", "application/zip"),
    ("report_html", "confronto_esempio_d.html", "Report completo (HTML)",
     "Confronto colorato: 15 aggiunte, 4 differenze, 11 argomenti solo dispensa, 10 conferme.", "text/html; charset=utf-8"),
    ("report_md", "confronto_esempio_d.md", "Report (Markdown)",
     "Lo stesso confronto in testo Markdown.", "text/markdown; charset=utf-8"),
    ("data_json", "confronto_dati.json", "Dati del confronto (JSON)",
     "Tutte le voci, i timestamp e i riferimenti alle pagine, in formato strutturato.", "application/json; charset=utf-8"),
    ("dispensa_originale", "dispensa_originale.pdf", "Dispensa originale (PDF)",
     "Il PDF del docente così come è stato fornito, senza modifiche.", "application/pdf"),
    ("trascrizione_txt", "trascrizione_testo.txt", "Trascrizione con timestamp (TXT)",
     "La lezione in testo, con minuti e secondi.", "text/plain; charset=utf-8"),
    ("dispensa_txt", "dispensa_testo.txt", "Testo della dispensa (TXT)",
     "Il testo estratto dal PDF, pagina per pagina.", "text/plain; charset=utf-8"),
]

_BY_KEY = {x[0]: x for x in FILE_SPECS}
_BY_FILENAME = {x[1].lower(): x for x in FILE_SPECS}


def comparison_dir(store, sid: str) -> Path:
    return store.session_dir(sid) / DIR_NAME


def has_comparison(store, sid: str) -> bool:
    return (comparison_dir(store, sid) / "confronto_dati.json").exists()


def load_data(store, sid: str) -> dict | None:
    path = comparison_dir(store, sid) / "confronto_dati.json"
    if not path.exists():
        return None
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None
    return data if isinstance(data, dict) else None


def file_list(store, sid: str) -> list[dict]:
    base = comparison_dir(store, sid)
    out = []
    data = load_data(store, sid) or {}
    specs = _manifest_specs(data) or FILE_SPECS
    for key, filename, label, desc, media_type in specs:
        p = base / filename
        if p.exists():
            out.append(
                {
                    "key": key,
                    "filename": filename,
                    "label": label,
                    "description": desc,
                    "media_type": media_type,
                    "size": p.stat().st_size,
                    "viewable": media_type.startswith(("application/pdf", "text/html")),
                }
            )
    return out


def _manifest_specs(data: dict) -> list[tuple]:
    """Le voci ``files`` prodotte dal confronto automatico, validate."""
    out: list[tuple] = []
    for item in data.get("files") or []:
        if not isinstance(item, dict):
            continue
        filename = str(item.get("filename") or "")
        if not filename or Path(filename).name != filename or "/" in filename or "\\" in filename:
            continue
        key = str(item.get("key") or filename)
        label = str(item.get("label") or filename)
        desc = str(item.get("description") or "")
        media_type = str(item.get("media_type") or "application/octet-stream")
        if any(x[0] == key for x in out):
            continue
        out.append((key, filename, label, desc, media_type))
    return out


def ui_payload(store, sid: str) -> dict | None:
    data = load_data(store, sid)
    if data is None:
        return None
    return {
        "meta": data.get("meta") or {},
        "aggiunte_audio": data.get("aggiunte_audio") or [],
        "differenze": data.get("differenze") or [],
        "solo_dispense": data.get("solo_dispense") or [],
        "conferme": data.get("conferme") or [],
        "files": file_list(store, sid),
    }


def resolve_file(store, sid: str, name: str) -> tuple[Path, dict] | None:
    """Trova un file del confronto per chiave stabile o nome file."""
    data = load_data(store, sid) or {}
    spec = next(
        (x for x in _manifest_specs(data) if x[0] == name or x[1].lower() == name.lower()),
        None,
    )
    if spec is None:
        spec = _BY_KEY.get(name) or _BY_FILENAME.get(name.lower())
    if not spec:
        return None
    key, filename, label, desc, media_type = spec
    path = comparison_dir(store, sid) / filename
    if not path.exists():
        return None
    return path, {"key": key, "filename": filename, "label": label, "media_type": media_type}
