"""Pacchetto di studio condiviso offline (.sbobina.zip).

Contiene i dati della sbobina, l'audio e, se presenti, note, schema, PDF e
annotazioni del PDF. Chi lo riceve lo importa dalla Libreria: viene creata una
nuova sbobina, senza sovrascrivere nulla. Nessun server, nessun account.
"""
from __future__ import annotations

import io
import json
import shutil
import uuid
import zipfile
from pathlib import Path

from . import APP_VERSION, schemas, workspace
from .store import now_iso

FORMAT = "sbobina-share"
VERSION = 1
MAX_PACK_BYTES = 750 * 1024 * 1024
MAX_COMPONENT_BYTES = 400 * 1024 * 1024
_ALLOWED_SESSION = (
    "title", "created_at", "duration", "language", "language_probability", "model",
    "segments", "peaks", "word_count", "subject", "tags", "audio_enhance",
    "transcribe_seconds", "diarization", "study_questions", "self_explanation",
    "unclear_points", "speaker_names", "speaker_colors",
)
_OPTIONAL = ("notes.json", "schema.json", "pdf_notes.json", "source.pdf")


class ShareError(ValueError):
    pass


def _zip_info(z: zipfile.ZipFile, name: str) -> zipfile.ZipInfo | None:
    try:
        return z.getinfo(name)
    except KeyError:
        return None


def _read_component(z: zipfile.ZipFile, name: str) -> bytes | None:
    info = _zip_info(z, name)
    if info is None:
        return None
    if info.file_size > MAX_COMPONENT_BYTES:
        raise ShareError("Il pacchetto contiene un file troppo grande")
    with z.open(info) as fh:
        return fh.read(MAX_COMPONENT_BYTES + 1)


def make_pack(store, sid: str) -> tuple[str, bytes]:
    """Crea il pacchetto ZIP di una sessione. Restituisce (nome file, byte)."""
    session = store.get(sid)
    if session is None:
        raise ShareError("Sbobina non trovata")
    sdir = store.session_dir(sid)
    audio = sdir / "audio.wav"
    if not audio.exists():
        raise ShareError("Questa sbobina non ha l’audio: non posso preparare il pacchetto condiviso")
    allowed = {k: session[k] for k in _ALLOWED_SESSION if k in session}
    pdf = sdir / "source.pdf"
    if "pdf" in session and pdf.exists():
        allowed["pdf"] = session["pdf"]
    files: dict[str, bytes] = {"audio.wav": audio.read_bytes()}
    for name in _OPTIONAL:
        p = sdir / name
        if p.exists():
            try:
                data = p.read_bytes()
            except OSError:
                continue
            if len(data) <= MAX_COMPONENT_BYTES:
                files[name] = data
    manifest = {
        "format": FORMAT, "version": VERSION, "app_version": APP_VERSION,
        "exported_at": now_iso(), "original_id": sid, "title": session.get("title") or "Sbobina",
        "files": sorted(files), "has_audio": True,
        "note": "Pacchetto di studio offline. Importalo in Sbobina → Libreria → Importa pacchetto condiviso.",
    }
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("manifest.json", json.dumps(manifest, ensure_ascii=False, indent=1))
        z.writestr("session.json", json.dumps(allowed, ensure_ascii=False))
        for name, data in files.items():
            z.writestr(name, data)
        z.writestr("LEGGIMI.txt", (
            "Pacchetto di studio Sbobina\n\n"
            "Come importarlo: apri Sbobina, vai in Libreria, premi «Importa pacchetto condiviso» e scegli questo file.\n"
            "Verrà creata una nuova sbobina con audio, trascrizione, tag, domande e note incluse.\n"
            "Il confronto con la dispensa non fa parte del pacchetto.\n"
        ))
    fname = (session.get("title") or "sbobina").replace("/", "-").replace("\\", "-")[:90] + " - pacchetto condiviso.zip"
    return fname, buf.getvalue()


def import_pack(store, filename: str, data: bytes) -> dict:
    """Importa un .sbobina.zip come nuova sessione. Non sovrascrive sessioni esistenti."""
    if not data or len(data) > MAX_PACK_BYTES:
        raise ShareError("Il file è vuoto o troppo grande per un pacchetto condiviso")
    try:
        z = zipfile.ZipFile(io.BytesIO(data))
    except (zipfile.BadZipFile, ValueError) as exc:
        raise ShareError("Il file non è un pacchetto Sbobina valido") from exc
    with z:
        names = set(z.namelist())
        if "manifest.json" not in names or "session.json" not in names or "audio.wav" not in names:
            raise ShareError("Pacchetto incompleto: manca manifest, sessione o audio")
        try:
            manifest = json.loads(_read_component(z, "manifest.json") or b"{}")
        except (json.JSONDecodeError, UnicodeDecodeError) as exc:
            raise ShareError("Manifest del pacchetto non leggibile") from exc
        if not isinstance(manifest, dict) or manifest.get("format") != FORMAT or int(manifest.get("version") or 0) > VERSION:
            raise ShareError("Formato del pacchetto non riconosciuto")
        try:
            payload = json.loads(_read_component(z, "session.json") or b"{}")
        except (json.JSONDecodeError, UnicodeDecodeError) as exc:
            raise ShareError("Sessione del pacchetto non leggibile") from exc
        if not isinstance(payload, dict):
            raise ShareError("Sessione del pacchetto non valida")
        segs = payload.get("segments")
        if not isinstance(segs, list) or not segs or not any(isinstance(x, dict) for x in segs):
            raise ShareError("Il pacchetto non contiene una trascrizione")
        # I dati di un pacchetto non possono scegliere l'id né sostituire file esistenti.
        allowed = {k: payload[k] for k in _ALLOWED_SESSION if k in payload}
        if "pdf" in payload and "source.pdf" in names:
            allowed["pdf"] = payload["pdf"]
        new_id = str(uuid.uuid4())
        old_source = payload.get("source") if isinstance(payload.get("source"), dict) else {}
        allowed["source"] = {"kind": "shared", "name": old_source.get("name") or (manifest.get("title") or "Sbobina"), "ext": "zip"}
        allowed["shared_from"] = {"title": manifest.get("title") or payload.get("title") or "Sbobina",
                                  "exported_at": manifest.get("exported_at"), "package": Path(filename or "").name}
        allowed["id"] = new_id
        allowed["status"] = "done"
        allowed["updated_at"] = now_iso()
        if "created_at" not in allowed:
            allowed["created_at"] = now_iso()
        sdir = store.ensure_dir(new_id)
        try:
            (sdir / "audio.wav").write_bytes(_read_component(z, "audio.wav") or b"")
            for name in _OPTIONAL:
                blob = _read_component(z, name)
                if blob is not None:
                    (sdir / name).write_bytes(blob)
            # Verifica lo schema prima di accettarlo; un file rotto non deve diventare una sessione mezza importata.
            if (sdir / "schema.json").exists():
                try:
                    schemas.normalize_model(json.loads((sdir / "schema.json").read_text(encoding="utf-8")))
                except Exception:
                    (sdir / "schema.json").unlink(missing_ok=True)
            store.save(allowed)
        except Exception:
            shutil.rmtree(sdir, ignore_errors=True)
            raise
        return {"session_id": new_id, "title": allowed.get("title") or "Sbobina",
                "files": len(names), "audio": True, "has_notes": "notes.json" in names, "has_pdf": "source.pdf" in names}
