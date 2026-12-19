"""Server HTTP locale (FastAPI) che serve l'interfaccia e le API di Sbobina."""

from __future__ import annotations

import logging
import json
import os
import re
import uuid
from pathlib import Path
from typing import Any
from urllib.parse import quote

from fastapi import Body, FastAPI, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.responses import FileResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles

from . import APP_NAME, APP_VERSION, catalog, chat, comparison_auto, comparisons, diarization, exam, exercises, exports, hardware, insights, live_schema, organization, paths, prepare, schemas, share, study, suggestions, unclear, workspace
from . import context as ai_context
from .config import LANGUAGE_NAMES, LANGUAGES, SettingsError, SettingsStore
from .jobs import JobBusy, JobManager
from .live import LiveError, LiveManager
from .store import SessionStore, default_title, now_iso, valid_id
from .transcriber import words_for_edited_text
from .transcriber import ModelManager

logger = logging.getLogger("sbobina.server")


# ---------------------------------------------------------------------------
# Dispositivi di input
# ---------------------------------------------------------------------------
def _input_devices() -> dict[str, Any]:
    try:
        import sounddevice as sd

        try:
            devices = sd.query_devices()
            hostapis = sd.query_hostapis()
        except Exception as exc:  # noqa: BLE001
            return {"devices": [], "default": None, "error": str(exc)}
        try:
            default_in = int(sd.default.device[0])
        except Exception:  # noqa: BLE001
            default_in = None
        out: list[dict[str, Any]] = []
        for idx, dev in enumerate(devices):
            try:
                if int(dev.get("max_input_channels", 0)) <= 0:
                    continue
                # mostriamo solo i dispositivi in grado di catturare a 16 kHz mono
                sd.check_input_settings(device=idx, samplerate=16000, channels=1, dtype="float32")
            except Exception:  # noqa: BLE001
                continue
            try:
                host = hostapis[int(dev.get("hostapi", 0))].get("name", "")
            except Exception:  # noqa: BLE001
                host = ""
            out.append(
                {
                    "index": idx,
                    "name": str(dev.get("name", f"Dispositivo {idx}")),
                    "hostapi": host,
                    "default_samplerate": dev.get("default_samplerate"),
                    "max_input_channels": dev.get("max_input_channels"),
                    "is_default": idx == default_in,
                }
            )
        return {"devices": out, "default": default_in, "error": None}
    except Exception as exc:  # noqa: BLE001
        return {"devices": [], "default": None, "error": str(exc)}


def _audio_range_response(request: Request, path: Path):
    if not path.exists():
        raise HTTPException(404, "Traccia audio non trovata")
    size = path.stat().st_size
    start = 0
    end = size - 1
    status = 200
    range_header = request.headers.get("range") or request.headers.get("Range")
    if range_header:
        match = re.match(r"bytes=(\d*)-(\d*)$", range_header.strip())
        if not match:
            return Response(status_code=416, headers={"Content-Range": f"bytes */{size}"})
        a, b = match.groups()
        try:
            if a == "":
                if b == "":
                    raise ValueError
                suffix = int(b)
                start = max(0, size - suffix)
                end = size - 1
            else:
                start = int(a)
                end = int(b) if b else size - 1
        except ValueError:
            return Response(status_code=416, headers={"Content-Range": f"bytes */{size}"})
        if start >= size or start < 0 or start > end:
            return Response(status_code=416, headers={"Content-Range": f"bytes */{size}"})
        end = min(end, size - 1)
        status = 206

    length = max(0, end - start + 1)

    def iterator():
        remaining = length
        with open(path, "rb") as fh:
            fh.seek(start)
            while remaining > 0:
                chunk = fh.read(min(262144, remaining))
                if not chunk:
                    break
                remaining -= len(chunk)
                yield chunk

    headers = {
        "Accept-Ranges": "bytes",
        "Content-Length": str(length),
        "Cache-Control": "no-store",
    }
    if status == 206:
        headers["Content-Range"] = f"bytes {start}-{end}/{size}"
    return StreamingResponse(iterator(), status_code=status, headers=headers, media_type="audio/wav")


def _session_facets(sessions: list[dict]) -> dict:
    """Valori di materia/tag presenti, con conteggio, per i filtri della libreria."""
    subjects: dict[str, int] = {}
    tags: dict[str, int] = {}
    for s in sessions:
        subj = (s.get("subject") or "").strip()
        if subj:
            subjects[subj] = subjects.get(subj, 0) + 1
        for tag in s.get("tags") or []:
            key = str(tag)
            tags[key] = tags.get(key, 0) + 1
    return {
        "subjects": [
            {"name": k, "count": v}
            for k, v in sorted(subjects.items(), key=lambda kv: (-kv[1], kv[0].casefold()))
        ],
        "tags": [
            {"name": k, "count": v}
            for k, v in sorted(tags.items(), key=lambda kv: (-kv[1], kv[0].casefold()))
        ],
    }


# ---------------------------------------------------------------------------
def create_app() -> FastAPI:
    app = FastAPI(title=APP_NAME, version=APP_VERSION, docs_url=None, redoc_url=None, openapi_url=None)
    settings_store = SettingsStore()
    store = SessionStore()
    models = ModelManager()
    jobs = JobManager(models, store)
    live = LiveManager(models, store)
    diar = diarization.DiarizationManager(store)
    groups = organization.GroupStore()
    study_store = study.StudyStore()
    downloads = catalog.DownloadManager()

    app.state.settings = settings_store
    app.state.store = store
    app.state.models = models
    app.state.jobs = jobs
    app.state.live = live
    app.state.diarization = diar
    app.state.groups = groups
    app.state.study = study_store
    app.state.downloads = downloads
    app.state.hardware = hardware.detect_hardware(str(paths.data_dir()))

    # Pulizia di residui di esecuzioni precedenti (mai su job attivi: all'avvio non ce ne sono).
    try:
        store.cleanup_partial()
        store.cleanup_tmp()
    except Exception:  # noqa: BLE001
        logger.exception("Pulizia iniziale fallita")

    # Al primo avvio scegli i modelli in base alle capacità del PC.
    try:
        if not (paths.data_dir() / "settings.json").exists():
            rec = app.state.hardware["recommended"]
            available = {m["id"] for m in catalog.all_status(None) if m.get("available")}

            def _fallback(choice: str) -> str:
                for candidate in (choice, "small", "base", "tiny"):
                    if candidate in available:
                        return candidate
                return choice

            settings_store.update(
                {
                    "file_model": _fallback(rec["file_model"]),
                    "live_model": _fallback(rec["live_model"]),
                }
            )
    except Exception:  # noqa: BLE001
        logger.exception("Consigli automatici non applicati")

    # ------------------------------------------------------------------ util
    def _session_or_404(sid: str) -> dict:
        if not valid_id(sid):
            raise HTTPException(404, "Sbobina non trovata")
        session = store.get(sid)
        if session is None:
            raise HTTPException(404, "Sbobina non trovata")
        return session

    def _meta_payload() -> dict:
        devices = _input_devices()
        return {
            "app_name": APP_NAME,
            "version": APP_VERSION,
            "languages": [{"code": c, "name": n} for c, n in LANGUAGES if c == "it"],
            "models": catalog.all_status(models.loaded_name),
            "downloads": downloads.snapshot(),
            "devices": devices.get("devices", []),
            "default_device": devices.get("default"),
            "devices_error": devices.get("error"),
            "data_dir": str(paths.data_dir()),
            "models_dir": str(paths.models_dir()),
            "stats": store.stats(),
            "disk": catalog.disk_usage_snapshot(),
            "hardware": app.state.hardware,
        }

    # ------------------------------------------------------------------ meta
    @app.get("/api/health")
    def health() -> dict:
        return {
            "ok": True,
            "name": APP_NAME,
            "version": APP_VERSION,
            "active_jobs": jobs.active_count(),
            "live_active": live.has_active(),
        }

    @app.get("/api/meta")
    def meta() -> dict:
        return _meta_payload()

    @app.get("/api/devices")
    def devices() -> dict:
        return _input_devices()

    @app.get("/api/hardware")
    def hardware_state() -> dict:
        return app.state.hardware

    @app.post("/api/hardware/refresh")
    def hardware_refresh() -> dict:
        app.state.hardware = hardware.detect_hardware(str(paths.data_dir()))
        return app.state.hardware

    @app.get("/api/models")
    def models_list() -> dict:
        return {"models": catalog.all_status(models.loaded_name), "downloads": downloads.snapshot()}

    @app.post("/api/models/{name}/download")
    def models_download(name: str) -> dict:
        if name not in catalog.MODEL_BY_ID:
            raise HTTPException(404, "Modello sconosciuto")
        try:
            state = downloads.start(name)
        except Exception as exc:  # noqa: BLE001
            raise HTTPException(500, f"Download non avviato: {exc}") from exc
        return {"name": name, "download": state}

    # ------------------------------------------------------------------ settings
    @app.get("/api/settings")
    def get_settings() -> dict:
        return {"settings": settings_store.load()}

    @app.patch("/api/settings")
    def patch_settings(payload: dict = Body(...)) -> dict:
        try:
            return {"settings": settings_store.update(payload)}
        except SettingsError as exc:
            raise HTTPException(400, str(exc)) from exc

    # ------------------------------------------------------------------ sessions
    def _groups_with_counts() -> list[dict]:
        counts: dict[str, int] = {}
        for sm in store.list_summaries():
            for gid in sm.get("group_ids") or []:
                counts[gid] = counts.get(gid, 0) + 1
        out = []
        for g in groups.list():
            item = dict(g)
            item["count"] = counts.get(g.get("id"), 0)
            out.append(item)
        return out

    @app.get("/api/groups")
    def groups_list() -> dict:
        return {"groups": _groups_with_counts()}

    @app.post("/api/groups")
    def group_create(payload: dict = Body(...)) -> dict:
        try:
            group = groups.create(payload.get("name"), payload.get("color"))
        except ValueError as exc:
            raise HTTPException(400, str(exc)) from exc
        return {"group": {**group, "count": 0}}

    @app.patch("/api/groups/{gid}")
    def group_patch(gid: str, payload: dict = Body(...)) -> dict:
        try:
            group = groups.update(gid, payload)
        except ValueError as exc:
            raise HTTPException(400, str(exc)) from exc
        if group is None:
            raise HTTPException(404, "Gruppo non trovato")
        return {"group": group}

    @app.delete("/api/groups/{gid}")
    def group_delete(gid: str) -> dict:
        if not groups.delete(gid):
            raise HTTPException(404, "Gruppo non trovato")
        for sm in store.list_summaries():
            ids = [x for x in (sm.get("group_ids") or []) if x != gid]
            if len(ids) != len(sm.get("group_ids") or []):
                store.update_details(sm["id"], {"group_ids": ids})
        return {"ok": True}

    @app.get("/api/sessions")
    def sessions_list(
        q: str | None = Query(None),
        subject: str | None = Query(None),
        tag: str | None = Query(None),
        group: str | None = Query(None),
        status: str | None = Query(None),
    ) -> dict:
        all_sessions = store.list_summaries()
        sessions = all_sessions
        if q and q.strip():
            needle = q.strip().casefold()
            sessions = [
                s for s in sessions
                if needle in " ".join(
                    [
                        str(s.get("title") or ""),
                        str(s.get("excerpt") or ""),
                        str(s.get("source_name") or ""),
                        str(s.get("subject") or ""),
                        " ".join(s.get("tags") or []),
                    ]
                ).casefold()
            ]
        if subject and subject.strip():
            wanted = subject.strip().casefold()
            sessions = [s for s in sessions if str(s.get("subject") or "").strip().casefold() == wanted]
        if tag and tag.strip():
            wanted = tag.strip().casefold()
            sessions = [
                s for s in sessions
                if any(str(t).casefold() == wanted for t in (s.get("tags") or []))
            ]
        if group and group.strip():
            wanted = group.strip()
            if wanted == "none":
                sessions = [s for s in sessions if not (s.get("group_ids") or [])]
            else:
                sessions = [s for s in sessions if wanted in (s.get("group_ids") or [])]
        if status and status.strip():
            wanted = status.strip().lower()
            sessions = [s for s in sessions if (s.get("listen_status") or "to_listen") == wanted]
        return {
            "sessions": sessions,
            "stats": store.stats(),
            "facets": _session_facets(all_sessions),
            "groups": _groups_with_counts(),
            "total": len(all_sessions),
        }

    @app.get("/api/sessions/{sid}")
    def session_get(sid: str) -> dict:
        session = _session_or_404(sid)
        out = dict(session)
        out["has_comparison"] = comparisons.has_comparison(store, sid)
        out["diarization_state"] = diar.state(sid)
        return out

    @app.patch("/api/sessions/{sid}")
    def session_patch(sid: str, payload: dict = Body(...)) -> dict:
        _session_or_404(sid)
        if isinstance(payload, dict) and "group_ids" in payload:
            try:
                ids = organization.normalize_group_ids(payload.get("group_ids"))
            except ValueError as exc:
                raise HTTPException(400, str(exc)) from exc
            known = {g["id"] for g in groups.list()}
            if any(gid not in known for gid in ids):
                raise HTTPException(400, "Gruppo non trovato")
            payload = {**payload, "group_ids": ids}
        try:
            updated = store.update_details(sid, payload)
        except ValueError as exc:
            raise HTTPException(400, str(exc)) from exc
        if updated is None:
            raise HTTPException(404, "Sbobina non trovata")
        return {"session": updated, "summary": store.summary(updated)}

    @app.delete("/api/sessions/{sid}")
    def session_delete(sid: str) -> dict:
        _session_or_404(sid)
        ok = store.delete(sid)
        if not ok:
            raise HTTPException(500, "Non sono riuscito a eliminare la sbobina")
        return {"ok": True}

    @app.put("/api/sessions/{sid}/transcript")
    def session_transcript_update(sid: str, payload: dict = Body(...)) -> dict:
        session = _session_or_404(sid)
        items = payload.get("segments") if isinstance(payload, dict) else None
        if not isinstance(items, list) or not items:
            raise HTTPException(400, "Nessuna correzione da salvare")
        segs = session.get("segments") or []
        updates: dict[int, str] = {}
        for item in items:
            if not isinstance(item, dict):
                raise HTTPException(400, "Correzione non valida")
            try:
                idx = int(item.get("index"))
            except (TypeError, ValueError) as exc:
                raise HTTPException(400, "Frase non valida") from exc
            if idx < 0 or idx >= len(segs):
                raise HTTPException(400, "Frase non trovata")
            text = " ".join(str(item.get("text") or "").split()).strip()
            if not text:
                raise HTTPException(400, "Una frase non può essere vuota")
            if len(text) > 4000:
                raise HTTPException(400, "La frase è troppo lunga (massimo 4000 caratteri)")
            updates[idx] = text
        changed = 0
        for idx, text in updates.items():
            seg = segs[idx]
            if str(seg.get("text") or "").strip() == text:
                continue
            seg["text"] = text
            seg["words"] = words_for_edited_text(
                text,
                float(seg.get("start") or 0.0),
                float(seg.get("end") or 0.0),
                seg.get("words") or [],
            )
            seg["edited"] = True
            changed += 1
        if changed:
            session["word_count"] = sum(len(s.get("words") or []) for s in segs)
            session["updated_at"] = now_iso()
            session["transcript_edited_at"] = now_iso()
            store.save(session)
        return {"session": session, "changed": changed, "summary": store.summary(session)}

    @app.get("/api/sessions/{sid}/audio")
    def session_audio(sid: str, request: Request):
        _session_or_404(sid)
        return _audio_range_response(request, store.audio_path(sid))

    @app.get("/api/sessions/{sid}/audio/download")
    def session_audio_download(sid: str):
        session = _session_or_404(sid)
        path = store.audio_path(sid)
        if not path.exists():
            raise HTTPException(404, "Audio non disponibile")
        label = "audio migliorato" if session.get("audio_enhance") else "audio"
        filename = exports.safe_filename(f"{session.get('title') or 'sbobina'} - {label}", "wav")
        return FileResponse(
            path,
            media_type="audio/wav",
            filename=filename,
            headers={"Cache-Control": "no-store"},
        )

    @app.get("/api/sessions/{sid}/export")
    def session_export(sid: str, fmt: str = Query("txt")):
        session = _session_or_404(sid)
        fmt = (fmt or "txt").lower()
        try:
            if fmt == "svg":
                model = schemas.load(store, sid)
                if not model:
                    raise HTTPException(404, "Questa sbobina non ha ancora uno schema a frecce")
                content = schemas.render_svg(model)
                media_type, ext = "image/svg+xml; charset=utf-8", "svg"
            elif fmt == "html":
                model = schemas.load(store, sid)
                svg = schemas.render_svg(model) if model else ""
                content = exports.export_full_html(session, svg)
                media_type, ext = "text/html; charset=utf-8", "html"
            else:
                content, media_type, ext = exports.export_content(session, fmt)
        except schemas.SchemaError as exc:
            raise HTTPException(400, str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(400, str(exc)) from exc
        filename = exports.safe_filename(session.get("title") or "sbobina", ext)
        disposition = (
            f"attachment; filename=\"sbobina.{ext}\"; filename*=UTF-8''{quote(filename)}"
        )
        return Response(
            content=content,
            media_type=media_type,
            headers={"Content-Disposition": disposition, "Cache-Control": "no-store"},
        )

    @app.get("/api/sessions/{sid}/share")
    def session_share(sid: str):
        _session_or_404(sid)
        try:
            filename, data = share.make_pack(store, sid)
        except share.ShareError as exc:
            raise HTTPException(400, str(exc)) from exc
        disposition = f"attachment; filename=\"sbobina-condivisa.zip\"; filename*=UTF-8''{quote(filename)}"
        return Response(content=data, media_type="application/zip",
                        headers={"Content-Disposition": disposition, "Cache-Control": "no-store"})

    @app.post("/api/share/import")
    async def share_import(file: UploadFile = File(...)) -> dict:
        data = await file.read(share.MAX_PACK_BYTES + 1)
        if len(data) > share.MAX_PACK_BYTES:
            raise HTTPException(400, "Il pacchetto è troppo grande (massimo 750 MB)")
        try:
            result = share.import_pack(store, file.filename or "pacchetto.zip", data)
        except share.ShareError as exc:
            raise HTTPException(400, str(exc)) from exc
        return {"ok": True, "session_id": result["session_id"], "title": result["title"], "result": result}

    @app.get("/api/sessions/{sid}/schema")
    def session_schema_get(sid: str) -> dict:
        _session_or_404(sid)
        try:
            model = schemas.load(store, sid)
        except schemas.SchemaError as exc:
            raise HTTPException(400, str(exc)) from exc
        return {"schema": model}

    @app.get("/api/sessions/{sid}/schema.json")
    def session_schema_json(sid: str):
        _session_or_404(sid)
        try:
            model = schemas.load(store, sid)
        except schemas.SchemaError as exc:
            raise HTTPException(400, str(exc)) from exc
        if not model:
            raise HTTPException(404, "Questa sbobina non ha uno schema a frecce")
        return Response(
            content=json.dumps(model, ensure_ascii=False, indent=2),
            media_type="application/json; charset=utf-8",
            headers={"Content-Disposition": 'attachment; filename="schema.json"', "Cache-Control": "no-store"},
        )

    @app.put("/api/sessions/{sid}/schema")
    def session_schema_put(sid: str, payload: dict = Body(...)) -> dict:
        _session_or_404(sid)
        model = payload.get("schema") if isinstance(payload, dict) else None
        if not isinstance(model, dict):
            raise HTTPException(400, "Schema mancante")
        try:
            saved = schemas.save(store, sid, model)
        except schemas.SchemaError as exc:
            raise HTTPException(400, str(exc)) from exc
        return {"schema": saved}

    @app.get("/api/sessions/{sid}/schema.svg")
    def session_schema_svg(sid: str):
        _session_or_404(sid)
        try:
            model = schemas.load(store, sid)
        except schemas.SchemaError as exc:
            raise HTTPException(400, str(exc)) from exc
        if not model:
            raise HTTPException(404, "Questa sbobina non ha ancora uno schema a frecce")
        return Response(
            content=schemas.render_svg(model),
            media_type="image/svg+xml; charset=utf-8",
            headers={"Cache-Control": "no-store"},
        )

    @app.get("/api/sessions/{sid}/comparison")
    def session_comparison(sid: str) -> dict:
        _session_or_404(sid)
        return {"comparison": comparisons.ui_payload(store, sid)}

    @app.post("/api/sessions/{sid}/comparison/generate")
    def session_comparison_generate(sid: str) -> dict:
        session = _session_or_404(sid)
        existing = comparisons.load_data(store, sid)
        if existing and not (existing.get("meta") or {}).get("automatico"):
            raise HTTPException(409, "Questa sbobina ha già un confronto preparato: non lo sovrascrivo.")
        if not session.get("pdf"):
            raise HTTPException(400, "Carica prima un PDF nella scheda PDF della sbobina.")
        try:
            comparison_auto.generate(store, sid)
        except comparison_auto.ComparisonAutoError as exc:
            raise HTTPException(400, str(exc)) from exc
        session = store.get(sid)
        if session:
            session["updated_at"] = now_iso()
            store.save(session)
        return {"comparison": comparisons.ui_payload(store, sid)}

    @app.get("/api/sessions/{sid}/comparison/file/{name}")
    def session_comparison_file(sid: str, name: str, inline: int = Query(0)):
        _session_or_404(sid)
        hit = comparisons.resolve_file(store, sid, name)
        if not hit:
            raise HTTPException(404, "File del confronto non trovato")
        path, info = hit
        return FileResponse(
            path,
            media_type=info["media_type"],
            filename=info["filename"],
            content_disposition_type="inline" if inline else "attachment",
            headers={"Cache-Control": "no-store"},
        )

    @app.get("/api/sessions/{sid}/diarization")
    def session_diarization_get(sid: str) -> dict:
        _session_or_404(sid)
        return diar.state(sid)

    @app.post("/api/sessions/{sid}/diarize")
    def session_diarize(sid: str) -> dict:
        _session_or_404(sid)
        try:
            return diar.start(sid)
        except diarization.DiarizationError as exc:
            raise HTTPException(400, str(exc)) from exc

    @app.post("/api/sessions/{sid}/unclear")
    def session_unclear_add(sid: str, payload: dict = Body(...)) -> dict:
        session = _session_or_404(sid)
        try:
            point = unclear.add_point(session, payload.get("segment"), payload.get("note", ""))
        except unclear.UnclearError as exc:
            raise HTTPException(400, str(exc)) from exc
        store.save(session)
        return {"point": point, "unclear_points": unclear.get_points(session)}

    @app.patch("/api/sessions/{sid}/unclear/{uid}")
    def session_unclear_update(sid: str, uid: str, payload: dict = Body(...)) -> dict:
        session = _session_or_404(sid)
        try:
            point = unclear.update_point(session, uid, payload)
        except unclear.UnclearError as exc:
            raise HTTPException(400, str(exc)) from exc
        if point is None:
            raise HTTPException(404, "Punto da chiarire non trovato")
        store.save(session)
        return {"point": point, "unclear_points": unclear.get_points(session)}

    @app.delete("/api/sessions/{sid}/unclear/{uid}")
    def session_unclear_delete(sid: str, uid: str) -> dict:
        session = _session_or_404(sid)
        if not unclear.delete_point(session, uid):
            raise HTTPException(404, "Punto da chiarire non trovato")
        store.save(session)
        return {"ok": True, "unclear_points": unclear.get_points(session)}

    @app.get("/api/sessions/{sid}/keypoints")
    def session_keypoints(sid: str) -> dict:
        session = _session_or_404(sid)
        return {"keypoints": insights.key_points(session)}

    @app.get("/api/sessions/{sid}/suggestions")
    def session_suggestions(sid: str, limit: int = Query(6, ge=1, le=12)) -> dict:
        session = _session_or_404(sid)
        return {
            "suggestions": suggestions.suggest(session, comparisons.load_data(store, sid), limit=limit),
            "note": "Spunti locali ed euristici, legati a una frase precisa: non sono un modello AI.",
        }

    @app.get("/api/sessions/{sid}/exercises")
    def session_exercises(sid: str, limit: int = Query(6, ge=1, le=12)) -> dict:
        session = _session_or_404(sid)
        return {
            "exercises": exercises.generate_exercises(session, limit=limit),
            "note": "Esercizi generati localmente dal contenuto della lezione: nessun modello AI.",
        }

    @app.post("/api/sessions/{sid}/prepare")
    def session_prepare(sid: str) -> dict:
        _session_or_404(sid)
        try:
            return prepare.prepare_session(store, sid)
        except prepare.PrepareError as exc:
            raise HTTPException(400, str(exc)) from exc

    @app.get("/api/study/plan")
    def study_plan_get() -> dict:
        return {"plan": study_store.plan(store.list_summaries())}

    def _all_full_sessions() -> list[dict]:
        rows = []
        for summary in store.list_summaries():
            sid = str(summary.get("id") or "")
            if not sid:
                continue
            full = store.get(sid)
            if full is not None:
                rows.append(full)
        return rows

    @app.post("/api/chat")
    def chat_ask(payload: dict = Body(...)) -> dict:
        question = payload.get("question")
        if not isinstance(question, str) or not question.strip():
            raise HTTPException(400, "Scrivi una domanda")
        if len(question) > 1200:
            raise HTTPException(400, "La domanda è troppo lunga (massimo 1200 caratteri)")
        sid = payload.get("session_id") or None
        sessions = [_session_or_404(sid)] if sid else _all_full_sessions()
        try:
            return chat.search(question, sessions, limit=payload.get("limit", 5))
        except (TypeError, ValueError) as exc:
            raise HTTPException(400, str(exc)) from exc

    @app.post("/api/exam/generate")
    def exam_generate(payload: dict = Body(default={})) -> dict:
        sid = (payload or {}).get("session_id") or None
        count = (payload or {}).get("count", 5)
        sessions = [_session_or_404(sid)] if sid else _all_full_sessions()
        try:
            return {"exam": exam.build_exam(sessions, session_id=sid, count=count)}
        except exam.ExamError as exc:
            raise HTTPException(400, str(exc)) from exc

    @app.get("/api/sessions/{sid}/self-explanation")
    def session_self_explanation_get(sid: str) -> dict:
        session = _session_or_404(sid)
        return {"self_explanation": study.get_self_explanation(session)}

    @app.put("/api/sessions/{sid}/self-explanation")
    def session_self_explanation_put(sid: str, payload: dict = Body(...)) -> dict:
        session = _session_or_404(sid)
        try:
            item = study.set_self_explanation(session, payload.get("text"))
        except study.StudyError as exc:
            raise HTTPException(400, str(exc)) from exc
        store.save(session)
        return {"self_explanation": item}

    @app.delete("/api/sessions/{sid}/self-explanation")
    def session_self_explanation_delete(sid: str) -> dict:
        session = _session_or_404(sid)
        session.pop("self_explanation", None)
        session["updated_at"] = now_iso()
        store.save(session)
        return {"ok": True, "self_explanation": None}

    @app.put("/api/study/exam-date")
    def study_exam_date(payload: dict = Body(...)) -> dict:
        try:
            study_store.set_exam_date(payload.get("exam_date"))
        except study.StudyError as exc:
            raise HTTPException(400, str(exc)) from exc
        return {"plan": study_store.plan(store.list_summaries())}

    @app.post("/api/study/done")
    def study_done(payload: dict = Body(...)) -> dict:
        try:
            study_store.set_done(payload.get("task_id"), payload.get("done"))
        except study.StudyError as exc:
            raise HTTPException(400, str(exc)) from exc
        return {"plan": study_store.plan(store.list_summaries())}

    @app.get("/api/sessions/{sid}/context")
    def session_context(sid: str, fmt: str = Query("json", alias="format")):
        session = _session_or_404(sid)
        try:
            payload = ai_context.build_context(store, sid)
        except KeyError as exc:
            raise HTTPException(404, "Sbobina non trovata") from exc
        fmt_low = (fmt or "json").lower()
        if fmt_low in ("md", "markdown"):
            text = ai_context.context_to_markdown(payload)
            filename = exports.safe_filename((session.get("title") or "sbobina") + " - contesto AI", "md")
            disposition = f"attachment; filename=\"contesto-ai.md\"; filename*=UTF-8''{quote(filename)}"
            return Response(
                content=text,
                media_type="text/markdown; charset=utf-8",
                headers={"Content-Disposition": disposition, "Cache-Control": "no-store"},
            )
        if fmt_low == "outline":
            text = ai_context.context_to_outline(payload)
            filename = exports.safe_filename((session.get("title") or "sbobina") + " - schema", "md")
            disposition = f"attachment; filename=\"schema.md\"; filename*=UTF-8''{quote(filename)}"
            return Response(
                content=text,
                media_type="text/markdown; charset=utf-8",
                headers={"Content-Disposition": disposition, "Cache-Control": "no-store"},
            )
        return payload

    # ------------------------------------------------------------------ documento, immagini, PDF
    @app.get("/api/sessions/{sid}/notes")
    def session_notes_get(sid: str) -> dict:
        session = _session_or_404(sid)
        return workspace.load_notes(store, sid, session)

    @app.put("/api/sessions/{sid}/notes")
    def session_notes_put(sid: str, payload: dict = Body(...)) -> dict:
        _session_or_404(sid)
        try:
            data = workspace.save_notes(store, sid, payload)
        except workspace.WorkspaceError as exc:
            raise HTTPException(400, str(exc)) from exc
        return {"ok": True, "updated_at": data["updated_at"]}

    @app.post("/api/sessions/{sid}/assets")
    async def session_asset_upload(sid: str, file: UploadFile = File(...)) -> dict:
        _session_or_404(sid)
        try:
            data = await file.read(workspace.MAX_ASSET_BYTES + 1)
        finally:
            try:
                await file.close()
            except Exception:  # noqa: BLE001
                pass
        try:
            return workspace.save_asset(store, sid, file.filename or "immagine", data)
        except workspace.WorkspaceError as exc:
            raise HTTPException(400, str(exc)) from exc

    @app.get("/api/sessions/{sid}/assets/{name}")
    def session_asset_get(sid: str, name: str):
        _session_or_404(sid)
        path = workspace.asset_path(store, sid, name)
        if path is None:
            raise HTTPException(404, "Immagine non trovata")
        ext = name.rsplit(".", 1)[-1].lower() if "." in name else ""
        return FileResponse(
            path,
            media_type=workspace.ASSET_EXTENSIONS.get(ext, "application/octet-stream"),
            headers={"Cache-Control": "no-store"},
        )

    @app.post("/api/sessions/{sid}/pdf")
    async def session_pdf_attach(sid: str, file: UploadFile = File(...)) -> dict:
        session = _session_or_404(sid)
        name = file.filename or "allegato.pdf"
        temp_path = paths.tmp_dir() / f"upload-pdf-{uuid.uuid4().hex}.pdf"
        size = 0
        try:
            with open(temp_path, "wb") as out:
                while True:
                    chunk = await file.read(4 * 1024 * 1024)
                    if not chunk:
                        break
                    size += len(chunk)
                    if size > 250 * 1024 * 1024:
                        raise ValueError("Il PDF supera i 250 MB.")
                    out.write(chunk)
        except Exception as exc:  # noqa: BLE001
            temp_path.unlink(missing_ok=True)
            raise HTTPException(400, f"Caricamento del PDF non riuscito: {exc}") from exc
        finally:
            try:
                await file.close()
            except Exception:  # noqa: BLE001
                pass
        try:
            if size == 0:
                raise workspace.PdfError("Il file PDF è vuoto.")
            pages = workspace.pdf_page_count(temp_path)
            workspace.clear_pdf_files(store, sid, remove_file=True)
            os.replace(temp_path, workspace.pdf_path(store, sid))
            pdf_meta = {"name": name, "pages": pages, "size": size, "added_at": now_iso()}
            session["pdf"] = pdf_meta
            session["updated_at"] = now_iso()
            store.save(session)
            return {"session": session, "pdf": pdf_meta}
        except workspace.WorkspaceError as exc:
            temp_path.unlink(missing_ok=True)
            raise HTTPException(400, str(exc)) from exc
        finally:
            try:
                temp_path.unlink(missing_ok=True)
            except OSError:
                pass

    @app.delete("/api/sessions/{sid}/pdf")
    def session_pdf_delete(sid: str) -> dict:
        session = _session_or_404(sid)
        workspace.clear_pdf_files(store, sid, remove_file=True)
        session.pop("pdf", None)
        session["updated_at"] = now_iso()
        store.save(session)
        return {"session": session}

    @app.get("/api/sessions/{sid}/pdf/pages/{page}.png")
    def session_pdf_page(sid: str, page: int):
        session = _session_or_404(sid)
        meta = session.get("pdf") or {}
        if not meta:
            raise HTTPException(404, "Nessun PDF allegato")
        if page < 1 or page > int(meta.get("pages") or 0):
            raise HTTPException(404, "Pagina del PDF inesistente")
        try:
            path = workspace.pdf_page_png(store, sid, page)
        except workspace.WorkspaceError as exc:
            raise HTTPException(400, str(exc)) from exc
        return FileResponse(path, media_type="image/png", headers={"Cache-Control": "no-store"})

    @app.get("/api/sessions/{sid}/pdf_notes")
    def session_pdf_notes_get(sid: str) -> dict:
        _session_or_404(sid)
        return workspace.load_pdf_notes(store, sid)

    @app.put("/api/sessions/{sid}/pdf_notes")
    def session_pdf_notes_put(sid: str, payload: dict = Body(...)) -> dict:
        session = _session_or_404(sid)
        meta = session.get("pdf") or {}
        page_count = int(meta.get("pages") or 0)
        if page_count <= 0:
            raise HTTPException(400, "Nessun PDF allegato")
        try:
            data = workspace.save_pdf_notes(store, sid, payload, page_count)
        except workspace.WorkspaceError as exc:
            raise HTTPException(400, str(exc)) from exc
        return {"ok": True, "updated_at": data["updated_at"]}

    # ------------------------------------------------------------------ upload / job
    @app.post("/api/files/transcribe")
    async def files_transcribe(
        file: UploadFile = File(...),
        title: str | None = Form(None),
        pdf: UploadFile | None = File(None),
    ) -> dict:
        if live.has_active():
            raise HTTPException(409, "C'è una registrazione dal vivo in corso: terminala prima di caricare un file.")
        if jobs.has_active():
            raise HTTPException(409, "C'è già una trascrizione in corso. Attendi che finisca.")

        filename = file.filename or "audio"
        suffix = Path(filename).suffix.lower().lstrip(".")[:12]
        temp_path = paths.tmp_dir() / f"upload-{uuid.uuid4().hex}.{suffix or 'bin'}"
        size = 0
        try:
            with open(temp_path, "wb") as out:
                while True:
                    chunk = await file.read(4 * 1024 * 1024)
                    if not chunk:
                        break
                    out.write(chunk)
                    size += len(chunk)
        except Exception as exc:  # noqa: BLE001
            try:
                temp_path.unlink(missing_ok=True)
            except OSError:
                pass
            raise HTTPException(500, f"Caricamento non riuscito: {exc}") from exc
        finally:
            try:
                await file.close()
            except Exception:  # noqa: BLE001
                pass

        if size == 0:
            try:
                temp_path.unlink(missing_ok=True)
            except OSError:
                pass
            raise HTTPException(400, "Il file è vuoto.")

        pdf_tmp_path: str | None = None
        pdf_name: str | None = None
        pdf_pages: int | None = None
        pdf_size = 0
        if pdf is not None and getattr(pdf, "filename", None):
            pdf_name = pdf.filename or "allegato.pdf"
            pdf_temp = paths.tmp_dir() / f"upload-pdf-{uuid.uuid4().hex}.pdf"
            try:
                with open(pdf_temp, "wb") as out:
                    while True:
                        chunk = await pdf.read(4 * 1024 * 1024)
                        if not chunk:
                            break
                        pdf_size += len(chunk)
                        if pdf_size > 250 * 1024 * 1024:
                            raise ValueError("Il PDF supera i 250 MB.")
                        out.write(chunk)
            except Exception as exc:  # noqa: BLE001
                pdf_temp.unlink(missing_ok=True)
                temp_path.unlink(missing_ok=True)
                raise HTTPException(400, f"Caricamento del PDF non riuscito: {exc}") from exc
            finally:
                try:
                    await pdf.close()
                except Exception:  # noqa: BLE001
                    pass
            try:
                if pdf_size == 0:
                    raise workspace.PdfError("Il file PDF è vuoto.")
                pdf_pages = workspace.pdf_page_count(pdf_temp)
            except workspace.WorkspaceError as exc:
                pdf_temp.unlink(missing_ok=True)
                temp_path.unlink(missing_ok=True)
                raise HTTPException(400, str(exc)) from exc
            pdf_tmp_path = str(pdf_temp)

        s = settings_store.load()
        clean_title = (title or "").strip() or default_title("file", filename)
        try:
            job = jobs.submit(
                tmp_path=str(temp_path),
                filename=filename,
                ext=suffix,
                size=size,
                title=clean_title,
                model=s["file_model"],
                language=s["language"],
                prompt=s["initial_prompt"],
                vad_filter=s["vad_filter"],
                audio_enhance=s.get("audio_enhance", "balanced"),
                pdf_tmp_path=pdf_tmp_path,
                pdf_name=pdf_name,
                pdf_pages=pdf_pages,
                pdf_size=pdf_size,
            )
        except JobBusy as exc:
            try:
                temp_path.unlink(missing_ok=True)
                if pdf_tmp_path:
                    Path(pdf_tmp_path).unlink(missing_ok=True)
            except OSError:
                pass
            raise HTTPException(409, str(exc)) from exc
        return job.snapshot(0)

    @app.get("/api/jobs/{job_id}")
    def job_state(job_id: str, from_: int = Query(0, alias="from", ge=0)) -> dict:
        job = jobs.get(job_id)
        if job is None:
            raise HTTPException(404, "Job non trovato")
        return job.snapshot(from_)

    @app.post("/api/jobs/{job_id}/cancel")
    def job_cancel(job_id: str) -> dict:
        job = jobs.cancel(job_id)
        if job is None:
            raise HTTPException(404, "Job non trovato")
        return job.snapshot(0)

    # ------------------------------------------------------------------ live
    @app.post("/api/live/start")
    def live_start(payload: dict = Body(default={})) -> dict:
        payload = payload or {}
        s = settings_store.load()
        if jobs.has_active():
            raise HTTPException(409, "C'è una trascrizione in corso: attendi che finisca prima di avviare il live.")
        if live.has_active():
            raise HTTPException(409, "C'è già una registrazione dal vivo in corso.")

        title = (payload.get("title") or "").strip() or default_title("live")
        language = payload.get("language") or s["language"]
        if language != "it":
            raise HTTPException(400, "Per ora Sbobina supporta solo la lingua italiana")
        model = payload.get("model") or s["live_model"]
        if model not in catalog.MODEL_BY_ID:
            raise HTTPException(400, "Modello non valido")
        prompt = payload.get("prompt")
        if prompt is None:
            prompt = s["initial_prompt"]
        interim = payload.get("interim")
        if interim is None:
            interim = s["live_interim"]
        device = payload["device"] if "device" in payload else s["audio_device"]
        if device in ("", "default"):
            device = None
        if device is not None:
            try:
                device = int(device)
            except (TypeError, ValueError) as exc:
                raise HTTPException(400, "Dispositivo audio non valido") from exc

        # Solo per test end-to-end: SBOBBINATRICE_TEST_STREAM_WAV sostituisce il
        # microfono con un file WAV (velocità simulata opzionale).
        stream_factory = None
        rec_id_ref: list[str] = [""]
        test_wav = os.environ.get("SBOBBINATRICE_TEST_STREAM_WAV")
        if test_wav:
            from .live import make_wav_stream_factory

            try:
                simulated_speed = float(os.environ.get("SBOBBINATRICE_TEST_STREAM_SPEED", "4"))
            except ValueError:
                simulated_speed = 4.0

            def _stop_rec() -> None:
                if rec_id_ref[0]:
                    live.stop(rec_id_ref[0])

            stream_factory = make_wav_stream_factory(str(test_wav), simulated_speed, _stop_rec)

        try:
            rec = live.start(
                title=title,
                device=device,
                language=language,
                model=model,
                prompt=str(prompt or "").strip(),
                interim_enabled=bool(interim),
                stream_factory=stream_factory,
            )
            rec_id_ref[0] = rec.id
        except LiveError as exc:
            raise HTTPException(400, str(exc)) from exc
        return rec.snapshot(0)

    @app.get("/api/live/{rec_id}")
    def live_state(rec_id: str, from_: int = Query(0, alias="from", ge=0)) -> dict:
        state = live.state(rec_id, from_)
        if state is None:
            raise HTTPException(404, "Registrazione non trovata")
        return state

    @app.get("/api/live/{rec_id}/schema")
    def live_schema_state(rec_id: str) -> dict:
        state = live.state(rec_id)
        if state is None:
            raise HTTPException(404, "Registrazione non trovata")
        return {"schema": live_schema.build_live_schema(state.get("segments") or [], state.get("interim") or "")}

    @app.post("/api/live/{rec_id}/pause")
    def live_pause(rec_id: str) -> dict:
        state = live.pause(rec_id)
        if state is None:
            raise HTTPException(404, "Registrazione non trovata")
        return state

    @app.post("/api/live/{rec_id}/resume")
    def live_resume(rec_id: str) -> dict:
        state = live.resume(rec_id)
        if state is None:
            raise HTTPException(404, "Registrazione non trovata")
        return state

    @app.post("/api/live/{rec_id}/stop")
    def live_stop(rec_id: str) -> dict:
        state = live.stop(rec_id)
        if state is None:
            raise HTTPException(404, "Registrazione non trovata")
        return state

    # ------------------------------------------------------------------ sistema
    @app.post("/api/system/open-data-folder")
    def open_data_folder() -> dict:
        try:
            if os.name == "nt":
                os.startfile(str(paths.data_dir()))  # type: ignore[attr-defined]
            else:
                raise RuntimeError("Apertura cartella supportata solo su Windows")
            return {"ok": True}
        except Exception as exc:  # noqa: BLE001
            raise HTTPException(500, f"Non riesco ad aprire la cartella: {exc}") from exc

    # ------------------------------------------------------------------ static
    static_root = paths.static_dir()
    if static_root.is_dir():
        app.mount("/static", StaticFiles(directory=str(static_root)), name="static")

        @app.get("/", include_in_schema=False)
        def index():
            return FileResponse(
                static_root / "index.html",
                media_type="text/html; charset=utf-8",
                headers={"Cache-Control": "no-cache"},
            )

        @app.get("/favicon.ico", include_in_schema=False)
        def favicon():
            ico = static_root / "favicon.ico"
            if not ico.exists():
                raise HTTPException(404)
            return FileResponse(ico, media_type="image/x-icon")

    return app
