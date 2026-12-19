"""Sbobina da riga di comando, per umani e per agenti AI.

Esempi:
    python -m app.cli list
    python -m app.cli context 7b2... --format md --out contesto.md
    python -m app.cli context --latest --format json
    python -m app.cli schema --latest --out schema.md
    python -m app.cli transcribe lezione.mp4 --pdf slide.pdf --out esito.json

Funziona anche dal pacchetto:  Sbobina.exe cli context <id> --out contesto.md
(con l'exe a finestra si consiglia sempre --out: senza console stdout va nel log).
"""
from __future__ import annotations

import argparse
import json
import mimetypes
import sys
import time
from pathlib import Path

from . import APP_VERSION, context as ai_context
from .store import SessionStore


class CliError(RuntimeError):
    pass


def _say(text: str) -> None:
    stream = sys.stdout
    if stream is not None:
        stream.write(text)
        if not text.endswith("\n"):
            stream.write("\n")
        try:
            stream.flush()
        except Exception:  # noqa: BLE001
            pass


def _warn(text: str) -> None:
    stream = sys.stderr
    if stream is not None:
        stream.write(text)
        if not text.endswith("\n"):
            stream.write("\n")


def _emit(text: str, out: str | None) -> None:
    if out:
        path = Path(out).expanduser()
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")
        _say(f"Scritto: {path}")
        return
    if sys.stdout is None:
        raise CliError("Nessuna console disponibile: indica --out <file>.")
    _say(text)


def _resolve_session(store: SessionStore, session: str | None, latest: bool) -> str:
    summaries = store.list_summaries()
    if not session or latest:
        if not summaries:
            raise CliError("Nessuna sbobina salvata.")
        return str(summaries[0]["id"])
    if store.get(session) is not None:
        return session
    matches = [s for s in summaries if str(s["id"]).startswith(session)]
    if len(matches) == 1:
        return str(matches[0]["id"])
    if len(matches) > 1:
        raise CliError("Prefisso di sessione ambiguo: " + ", ".join(str(m["id"]) for m in matches))
    raise CliError(f"Sessione non trovata: {session}")


def _cmd_list(args) -> int:
    store = SessionStore()
    sessions = store.list_summaries()
    if args.subject:
        wanted = args.subject.strip().casefold()
        sessions = [s for s in sessions if str(s.get("subject") or "").strip().casefold() == wanted]
    if args.tag:
        wanted = args.tag.strip().casefold()
        sessions = [s for s in sessions if any(str(t).casefold() == wanted for t in (s.get("tags") or []))]
    if args.as_json:
        _emit(json.dumps(sessions, ensure_ascii=False, indent=2), args.out)
        return 0
    if args.out:
        lines = ["id\ttitolo\tmateria\ttag\tdata"]
        for s in sessions:
            lines.append(
                "\t".join(
                    [
                        str(s.get("id") or ""),
                        str(s.get("title") or ""),
                        str(s.get("subject") or ""),
                        ", ".join(str(t) for t in (s.get("tags") or [])),
                        str(s.get("created_at") or ""),
                    ]
                )
            )
        _emit("\n".join(lines) + "\n", args.out)
        return 0
    if not sessions:
        _say("Nessuna sbobina.")
        return 0
    for s in sessions:
        extras = []
        if s.get("subject"):
            extras.append("materia: " + str(s["subject"]))
        if s.get("tags"):
            extras.append("tag: " + ", ".join(str(t) for t in s["tags"]))
        _say(
            f"{s.get('id')}  {s.get('title')}  "
            f"({round(float(s.get('duration') or 0))}s, {s.get('segment_count')} frasi)"
            + ("  — " + " · ".join(extras) if extras else "")
        )
    return 0


def _cmd_context(args) -> int:
    store = SessionStore()
    sid = _resolve_session(store, args.session, args.latest)
    try:
        payload = ai_context.build_context(store, sid)
    except KeyError as exc:
        raise CliError(f"Sessione non trovata: {sid}") from exc
    fmt = args.format
    if fmt == "json":
        text = json.dumps(payload, ensure_ascii=False, indent=2) + "\n"
    else:
        text = ai_context.context_to_markdown(payload)
    _emit(text, args.out)
    return 0


def _cmd_schema(args) -> int:
    store = SessionStore()
    sid = _resolve_session(store, args.session, args.latest)
    try:
        payload = ai_context.build_context(store, sid)
    except KeyError as exc:
        raise CliError(f"Sessione non trovata: {sid}") from exc
    text = ai_context.context_to_outline(payload)
    _emit(text, args.out)
    return 0


def _cmd_transcribe(args) -> int:
    from fastapi.testclient import TestClient

    from . import catalog
    from .config import LANGUAGE_NAMES
    from .server import create_app

    source = Path(args.input).expanduser()
    if not source.is_file():
        raise CliError(f"File non trovato: {source}")
    if args.model and args.model not in catalog.MODEL_BY_ID:
        raise CliError("Modello sconosciuto. Modelli: " + ", ".join(catalog.MODEL_BY_ID))
    if args.language and args.language != "it":
        raise CliError("Per ora Sbobina supporta solo la lingua italiana.")
    if args.tags and len([t for t in args.tags.split(",") if t.strip()]) > 12:
        raise CliError("Massimo 12 tag.")

    app = create_app()
    client = TestClient(app)
    original = None
    patched: dict = {}
    try:
        original = client.get("/api/settings").json().get("settings") or {}
        if args.model:
            patched["file_model"] = args.model
        if args.language:
            patched["language"] = args.language
        if args.enhance:
            patched["audio_enhance"] = args.enhance
        if patched:
            r = client.patch("/api/settings", json=patched)
            if r.status_code != 200:
                raise CliError(f"Impostazioni non valide: {r.text[:300]}")
        files = [("file", (source.name, source.open("rb"), mimetypes.guess_type(source.name)[0] or "application/octet-stream"))]
        if args.pdf:
            pdf_path = Path(args.pdf).expanduser()
            if not pdf_path.is_file():
                raise CliError(f"PDF non trovato: {pdf_path}")
            files.append(("pdf", (pdf_path.name, pdf_path.open("rb"), "application/pdf")))
        data = {}
        if args.title:
            data["title"] = args.title
        try:
            r = client.post("/api/files/transcribe", files=files, data=data)
        finally:
            for _, item in files:
                try:
                    item[1].close()
                except Exception:  # noqa: BLE001
                    pass
        if r.status_code != 200:
            detail = r.text[:400]
            try:
                detail = str(r.json().get("detail") or detail)
            except Exception:  # noqa: BLE001
                pass
            raise CliError(f"Trascrizione non avviata ({r.status_code}): {detail}")
        job_id = r.json()["job_id"]
        if not args.quiet:
            _warn(f"Trascrizione avviata (job {job_id[:8]}…)")
        last_print = -1
        deadline = time.time() + 6 * 3600
        while True:
            if time.time() > deadline:
                raise CliError("Tempo scaduto in attesa della trascrizione.")
            jr = client.get(f"/api/jobs/{job_id}").json()
            status = jr.get("status")
            pct = int(round(float(jr.get("progress") or 0) * 100))
            if not args.quiet and pct // 10 != last_print:
                last_print = pct // 10
                _warn(f"{status}… {pct}% — {jr.get('stage') or ''}")
            if status in ("done", "error", "cancelled"):
                break
            time.sleep(0.4)
        if status != "done":
            raise CliError(f"Trascrizione non riuscita ({status}): {jr.get('error') or 'annullata'}")
        sid = jr.get("session_id") or r.json().get("session_id")
        if args.subject or args.tags:
            change: dict = {}
            if args.subject:
                change["subject"] = args.subject
            if args.tags:
                change["tags"] = args.tags
            pr = client.patch(f"/api/sessions/{sid}", json=change)
            if pr.status_code != 200:
                raise CliError(f"Materia/tag non salvati: {pr.text[:300]}")
        session = client.get(f"/api/sessions/{sid}").json()
        result = {
            "session_id": sid,
            "title": session.get("title"),
            "segments": len(session.get("segments") or []),
            "duration": session.get("duration"),
            "language": session.get("language"),
            "subject": session.get("subject") or "",
            "tags": session.get("tags") or [],
            "word_count": session.get("word_count"),
        }
        if args.context_out:
            payload = ai_context.build_context(SessionStore(), sid)
            cp = Path(args.context_out).expanduser()
            cp.parent.mkdir(parents=True, exist_ok=True)
            cp.write_text(ai_context.context_to_markdown(payload), encoding="utf-8")
            result["context_file"] = str(cp)
        text = json.dumps(result, ensure_ascii=False, indent=2) + "\n"
        if args.out:
            p = Path(args.out).expanduser()
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(text, encoding="utf-8")
            _say(f"Sbobina pronta: {sid} — risultato in {p}")
        _say(text)
        if not args.quiet:
            _warn("Per il contesto AI: python -m app.cli context " + sid + " --out contesto.md")
        return 0
    finally:
        if original is not None and patched:
            try:
                client.patch(
                    "/api/settings",
                    json={k: original.get(k) for k in patched},
                )
            except Exception:  # noqa: BLE001
                pass
        try:
            client.close()
        except Exception:  # noqa: BLE001
            pass


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="sbobina-cli",
        description=f"Sbobina {APP_VERSION} — trascrizioni locali e contesto per AI",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    p_list = sub.add_parser("list", help="Elenca le sbobine salvate")
    p_list.add_argument("--subject", help="Filtra per materia")
    p_list.add_argument("--tag", help="Filtra per tag")
    p_list.add_argument("--json", dest="as_json", action="store_true", help="Output JSON")
    p_list.add_argument("--out", help="Salva l'elenco in un file")
    p_list.set_defaults(func=_cmd_list)

    p_ctx = sub.add_parser("context", help="Esporta il contesto completo (trascrizione + documento + PDF + punti chiave)")
    p_ctx.add_argument("session", nargs="?", help="ID (o prefisso) della sessione; ometti per l'ultima")
    p_ctx.add_argument("--latest", action="store_true", help="Usa la sbobina più recente")
    p_ctx.add_argument("--format", choices=["md", "json"], default="md")
    p_ctx.add_argument("--out", help="File di destinazione (consigliato); senza, stampa a console")
    p_ctx.set_defaults(func=_cmd_context)

    p_schema = sub.add_parser("schema", help="Bozza di schema di studio in Markdown (estrattiva, senza AI)")
    p_schema.add_argument("session", nargs="?")
    p_schema.add_argument("--latest", action="store_true")
    p_schema.add_argument("--out", help="File di destinazione")
    p_schema.set_defaults(func=_cmd_schema)

    p_tr = sub.add_parser("transcribe", help="Trascrive un file locale (e facoltativamente un PDF) salvando una nuova sbobina")
    p_tr.add_argument("input", help="File audio/video (MP4, MP3, WAV, M4A, ...)")
    p_tr.add_argument("--pdf", help="PDF di slide da allegare")
    p_tr.add_argument("--title", help="Titolo della sbobina")
    p_tr.add_argument("--subject", help="Materia")
    p_tr.add_argument("--tags", help="Tag separati da virgola")
    p_tr.add_argument("--model", help="Modello per i file (tiny, base, small, medium)")
    p_tr.add_argument("--language", default=None, help="Per ora solo «it» (italiano)")
    p_tr.add_argument("--enhance", choices=["off", "light", "balanced", "strong"], help="Miglioramento audio (default: impostazione dell'app)")
    p_tr.add_argument("--out", help="Salva l'esito JSON in questo file")
    p_tr.add_argument("--context-out", help="Scrivi anche il contesto Markdown per l'AI")
    p_tr.add_argument("--quiet", action="store_true")
    p_tr.set_defaults(func=_cmd_transcribe)
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    try:
        return int(args.func(args))
    except CliError as exc:
        _warn(f"Errore: {exc}")
        return 2
    except KeyboardInterrupt:
        _warn("Interrotto.")
        return 130


if __name__ == "__main__":
    raise SystemExit(main())
