"""Documento modificabile, immagini, PDF e annotazioni per ogni sbobina."""

from __future__ import annotations

import html
import json
import math
import os
import re
import threading
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any

from . import paths
from .config import LANGUAGE_NAMES
from .exports import clock
from .store import SessionStore, now_iso

HEX_COLOR = re.compile(r"^#[0-9a-fA-F]{3,8}$")
DEFAULT_STROKE_COLOR = "#1f1c16"
NOTES_HTML_LIMIT = 1_500_000
MAX_STROKES = 4000
MAX_POINTS = 6000
MAX_PDF_STROKES = 4000
MAX_PDF_TEXTS = 300


class WorkspaceError(ValueError):
    """Dato non valido per documento, annotazioni o PDF."""


class PdfError(WorkspaceError):
    """PDF non valido o non leggibile."""


_write_lock = threading.RLock()


def _atomic_write(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + f".{os.getpid()}.{threading.get_ident()}.tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    os.replace(tmp, path)


# ---------------------------------------------------------------------------
# Documento (note) — initial content and validation
# ---------------------------------------------------------------------------
def _date_it(iso: str) -> str:
    try:
        return datetime.fromisoformat(iso).strftime("%d/%m/%Y")
    except Exception:  # noqa: BLE001
        return ""


def _lang_name(code: str) -> str:
    if not code:
        return "lingua non rilevata"
    return LANGUAGE_NAMES.get(code, str(code).upper())


def default_notes_html(session: dict) -> str:
    """Il documento iniziale generato automaticamente dall'audio."""
    title = html.escape(session.get("title") or "Sbobina")
    meta = " · ".join(
        part
        for part in (
            _date_it(session.get("created_at") or ""),
            clock(session.get("duration") or 0),
            _lang_name(session.get("language") or ""),
        )
        if part
    )
    parts: list[str] = [
        f"<h1>{title}</h1>",
        f'<p class="doc-meta">{html.escape(meta)}</p>',
    ]
    for seg in session.get("segments") or []:
        text = str(seg.get("text") or "").strip()
        if text:
            parts.append(f"<p>{html.escape(text)}</p>")
    try:
        from . import insights

        kps = insights.key_points(session)
    except Exception:  # noqa: BLE001
        kps = []
    if kps:
        parts.append("<h2>Punti chiave</h2>")
        parts.append(
            "<ul>"
            + "".join(f"<li>{html.escape(str(k.get('text') or ''))}</li>" for k in kps)
            + "</ul>"
        )
    parts.append("<h2>I miei appunti</h2>")
    parts.append("<p><br></p>")
    return "\n".join(parts)


def notes_path(store: SessionStore, sid: str) -> Path:
    return store.session_dir(sid) / "notes.json"


def load_notes(store: SessionStore, sid: str, session: dict) -> dict:
    path = notes_path(store, sid)
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, dict) and isinstance(data.get("html"), str):
            return {
                "version": 1,
                "html": data.get("html") or "",
                "strokes": data.get("strokes") or [],
                "updated_at": data.get("updated_at") or now_iso(),
            }
    except FileNotFoundError:
        pass
    except Exception:  # noqa: BLE001
        pass
    data = {
        "version": 1,
        "html": default_notes_html(session),
        "strokes": [],
        "updated_at": now_iso(),
    }
    with _write_lock:
        _atomic_write(path, data)
    return data


def ensure_notes(store: SessionStore, session: dict) -> None:
    """Crea notes.json subito dopo la trascrizione (se non esiste già)."""
    sid = session.get("id")
    if not sid:
        return
    path = notes_path(store, sid)
    if path.exists():
        return
    try:
        load_notes(store, sid, session)
    except Exception:  # noqa: BLE001
        pass


def _finite_number(value: Any, lo: float, hi: float, what: str) -> float:
    try:
        number = float(value)
    except (TypeError, ValueError) as exc:
        raise WorkspaceError(f"{what} non valido") from exc
    if not math.isfinite(number) or number < lo or number > hi:
        raise WorkspaceError(f"{what} fuori intervallo")
    return number


def clean_doc_strokes(strokes: Any) -> list[dict]:
    """Strokes del documento: punti in unità documento (larghezza di riferimento 900)."""
    if strokes is None:
        return []
    if not isinstance(strokes, list) or len(strokes) > MAX_STROKES:
        raise WorkspaceError("Troppi tratti nel documento")
    out: list[dict] = []
    for stroke in strokes:
        if not isinstance(stroke, dict):
            continue
        points = stroke.get("points") or []
        if not isinstance(points, list) or len(points) > MAX_POINTS:
            continue
        clean_points: list[list[float]] = []
        for point in points:
            if not isinstance(point, (list, tuple)) or len(point) != 2:
                continue
            try:
                x = float(point[0])
                y = float(point[1])
            except (TypeError, ValueError):
                continue
            if not (math.isfinite(x) and math.isfinite(y)):
                continue
            clean_points.append([round(x, 2), round(y, 2)])
        if len(clean_points) < 2:
            continue
        color = str(stroke.get("color") or DEFAULT_STROKE_COLOR)
        if not HEX_COLOR.match(color):
            color = DEFAULT_STROKE_COLOR
        try:
            width = float(stroke.get("width") or 2.5)
        except (TypeError, ValueError):
            width = 2.5
        if not math.isfinite(width) or width <= 0:
            width = 2.5
        width = max(0.5, min(60.0, width))
        out.append(
            {
                "tool": "highlighter" if stroke.get("tool") == "highlighter" else "pen",
                "color": color,
                "width": round(width, 2),
                "points": clean_points,
            }
        )
    return out


def save_notes(store: SessionStore, sid: str, payload: dict) -> dict:
    if not isinstance(payload, dict):
        raise WorkspaceError("Payload non valido")
    html_value = payload.get("html")
    if not isinstance(html_value, str):
        raise WorkspaceError("campo html mancante")
    if len(html_value) > NOTES_HTML_LIMIT:
        raise WorkspaceError("Il documento è troppo grande")
    strokes = clean_doc_strokes(payload.get("strokes") or [])
    data = {"version": 1, "html": html_value, "strokes": strokes, "updated_at": now_iso()}
    with _write_lock:
        _atomic_write(notes_path(store, sid), data)
    return data


# ---------------------------------------------------------------------------
# Immagini allegate al documento
# ---------------------------------------------------------------------------
ASSET_EXTENSIONS = {
    "png": "image/png",
    "jpg": "image/jpeg",
    "jpeg": "image/jpeg",
    "gif": "image/gif",
    "webp": "image/webp",
    "bmp": "image/bmp",
}
ASSET_NAME_RE = re.compile(r"^[0-9a-f]{32}\.(png|jpg|jpeg|gif|webp|bmp)$")
MAX_ASSET_BYTES = 25 * 1024 * 1024


def assets_dir(store: SessionStore, sid: str) -> Path:
    d = store.session_dir(sid) / "assets"
    d.mkdir(parents=True, exist_ok=True)
    return d


def save_asset(store: SessionStore, sid: str, filename: str, data: bytes) -> dict:
    if not data:
        raise WorkspaceError("Immagine vuota")
    if len(data) > MAX_ASSET_BYTES:
        raise WorkspaceError("Immagine troppo grande (massimo 25 MB)")
    ext = Path(filename or "").suffix.lower().lstrip(".")
    if ext == "jpe":
        ext = "jpg"
    if ext not in ASSET_EXTENSIONS:
        raise WorkspaceError("Formato immagine non supportato (usa PNG, JPG, GIF, WEBP o BMP)")
    # Verifica minimale del magic number per i formati più comuni
    sig = data[:12]
    ok = True
    if ext == "png":
        ok = sig.startswith(b"\x89PNG\r\n\x1a\n")
    elif ext in ("jpg", "jpeg"):
        ok = sig.startswith(b"\xff\xd8")
    elif ext == "gif":
        ok = sig[:6] in (b"GIF87a", b"GIF89a")
    elif ext == "webp":
        ok = sig[:4] == b"RIFF" and sig[8:12] == b"WEBP"
    elif ext == "bmp":
        ok = sig[:2] == b"BM"
    if not ok:
        raise WorkspaceError("Il file non sembra un'immagine valida")
    name = f"{uuid.uuid4().hex}.{ext}"
    d = assets_dir(store, sid)
    with _write_lock:
        (d / name).write_bytes(data)
    return {
        "name": filename,
        "file": name,
        "size": len(data),
        "url": f"/api/sessions/{sid}/assets/{name}",
    }


def asset_path(store: SessionStore, sid: str, name: str) -> Path | None:
    if not ASSET_NAME_RE.match(name or ""):
        return None
    path = store.session_dir(sid) / "assets" / name
    if not path.is_file():
        return None
    return path


# ---------------------------------------------------------------------------
# PDF: lettura, conteggio pagine, rendering delle pagine
# ---------------------------------------------------------------------------
def _import_pymupdf():
    try:
        import pymupdf  # type: ignore

        return pymupdf
    except Exception:  # noqa: BLE001
        try:
            import fitz  # type: ignore

            return fitz
        except Exception as exc:  # noqa: BLE001
            raise PdfError("Il supporto PDF non è disponibile in questa installazione") from exc


def pdf_page_count(path: str | Path) -> int:
    pymupdf = _import_pymupdf()
    try:
        # Si apre da una copia in memoria: su Windows MuPDF può trattenere il file
        # aperto in caso di errore, impedendone la cancellazione.
        doc = pymupdf.open(stream=Path(path).read_bytes(), filetype="pdf")
    except Exception as exc:  # noqa: BLE001
        raise PdfError("Il file non è un PDF valido o è danneggiato.") from exc
    try:
        if getattr(doc, "needs_pass", False):
            raise PdfError("Il PDF è protetto da password: rimuovila e riprova.")
        count = int(doc.page_count)
        if count <= 0:
            raise PdfError("Il PDF non contiene pagine.")
        return count
    finally:
        try:
            doc.close()
        except Exception:  # noqa: BLE001
            pass


def render_pdf_page(pdf_path: str | Path, page_number: int, out_path: str | Path, zoom: float = 1.6) -> Path:
    """Rende una pagina (1-based) in PNG. Salva su out_path."""
    pymupdf = _import_pymupdf()
    out_path = Path(out_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    try:
        doc = pymupdf.open(stream=Path(pdf_path).read_bytes(), filetype="pdf")
    except Exception as exc:  # noqa: BLE001
        raise PdfError("Il PDF non è leggibile.") from exc
    try:
        if page_number < 1 or page_number > doc.page_count:
            raise PdfError("Pagina del PDF inesistente.")
        page = doc.load_page(page_number - 1)
        matrix = pymupdf.Matrix(zoom, zoom)
        pix = page.get_pixmap(matrix=matrix, alpha=False)
        tmp = out_path.with_suffix(".tmp.png")
        pix.save(str(tmp))
        os.replace(tmp, out_path)
        return out_path
    finally:
        try:
            doc.close()
        except Exception:  # noqa: BLE001
            pass


def extract_pdf_text_pages(pdf_path: str | Path) -> list[str]:
    """Testo (senza layout) di ogni pagina del PDF, per il contesto AI."""
    pymupdf = _import_pymupdf()
    try:
        doc = pymupdf.open(stream=Path(pdf_path).read_bytes(), filetype="pdf")
    except Exception as exc:  # noqa: BLE001
        raise PdfError("Il PDF non è leggibile.") from exc
    try:
        if getattr(doc, "needs_pass", False):
            raise PdfError("Il PDF è protetto da password.")
        out: list[str] = []
        for i in range(doc.page_count):
            try:
                page = doc.load_page(i)
                out.append((page.get_text("text") or "").strip())
            except Exception:  # noqa: BLE001
                out.append("")
        return out
    finally:
        try:
            doc.close()
        except Exception:  # noqa: BLE001
            pass


def pdf_notes_path(store: SessionStore, sid: str) -> Path:
    return store.session_dir(sid) / "pdf_notes.json"


def load_pdf_notes(store: SessionStore, sid: str) -> dict:
    try:
        raw = json.loads(pdf_notes_path(store, sid).read_text(encoding="utf-8"))
        if isinstance(raw, dict) and isinstance(raw.get("pages"), dict):
            return {"version": 1, "pages": raw["pages"], "updated_at": raw.get("updated_at") or now_iso()}
    except Exception:  # noqa: BLE001
        pass
    return {"version": 1, "pages": {}, "updated_at": now_iso()}


def _clean_color(value: Any) -> str:
    color = str(value or DEFAULT_STROKE_COLOR)
    return color if HEX_COLOR.match(color) else DEFAULT_STROKE_COLOR


def clean_pdf_strokes(strokes: Any) -> list[dict]:
    """Strokes sul PDF: coordinate normalizzate 0..1, larghezza come frazione della larghezza pagina."""
    if strokes is None:
        return []
    if not isinstance(strokes, list) or len(strokes) > MAX_PDF_STROKES:
        raise WorkspaceError("Troppi tratti nel PDF")
    out: list[dict] = []
    for stroke in strokes:
        if not isinstance(stroke, dict):
            continue
        points = stroke.get("points") or []
        if not isinstance(points, list) or len(points) > MAX_POINTS:
            continue
        clean_points: list[list[float]] = []
        for point in points:
            if not isinstance(point, (list, tuple)) or len(point) != 2:
                continue
            try:
                x = float(point[0])
                y = float(point[1])
            except (TypeError, ValueError):
                continue
            if not (math.isfinite(x) and math.isfinite(y)):
                continue
            clean_points.append([round(min(1.0, max(0.0, x)), 4), round(min(1.0, max(0.0, y)), 4)])
        if len(clean_points) < 2:
            continue
        try:
            width = float(stroke.get("width") or 0.004)
        except (TypeError, ValueError):
            width = 0.004
        if not math.isfinite(width):
            width = 0.004
        out.append(
            {
                "tool": "highlighter" if stroke.get("tool") == "highlighter" else "pen",
                "color": _clean_color(stroke.get("color")),
                "width": round(min(0.12, max(0.0005, width)), 5),
                "points": clean_points,
            }
        )
    return out


def clean_pdf_texts(texts: Any) -> list[dict]:
    if texts is None:
        return []
    if not isinstance(texts, list) or len(texts) > MAX_PDF_TEXTS:
        raise WorkspaceError("Troppe note di testo nel PDF")
    out: list[dict] = []
    for item in texts:
        if not isinstance(item, dict):
            continue
        text = item.get("text")
        if not isinstance(text, str):
            continue
        text = text[:5000]
        try:
            x = min(1.0, max(0.0, float(item.get("x") or 0)))
            y = min(1.0, max(0.0, float(item.get("y") or 0)))
            w = min(1.0, max(0.06, float(item.get("w") or 0.3)))
        except (TypeError, ValueError):
            continue
        out.append(
            {
                "id": re.sub(r"[^a-zA-Z0-9_-]", "", str(item.get("id") or ""))[:40] or uuid.uuid4().hex[:12],
                "x": round(x, 4),
                "y": round(y, 4),
                "w": round(w, 4),
                "text": text,
                "color": _clean_color(item.get("color")),
            }
        )
    return out


def clean_pdf_notes(payload: dict, page_count: int) -> dict:
    if not isinstance(payload, dict):
        raise WorkspaceError("Payload annotazioni non valido")
    pages = payload.get("pages")
    if not isinstance(pages, dict):
        raise WorkspaceError("Campo pages mancante")
    out: dict[str, dict] = {}
    if len(pages) > max(1, page_count) + 5:
        raise WorkspaceError("Troppe pagine annotate")
    for key, value in pages.items():
        try:
            idx = int(key)
        except (TypeError, ValueError):
            continue
        if idx < 1 or idx > page_count or not isinstance(value, dict):
            continue
        strokes = clean_pdf_strokes(value.get("strokes") or [])
        texts = clean_pdf_texts(value.get("texts") or [])
        if strokes or texts:
            out[str(idx)] = {"strokes": strokes, "texts": texts}
    return {"version": 1, "pages": out, "updated_at": now_iso()}


def save_pdf_notes(store: SessionStore, sid: str, payload: dict, page_count: int) -> dict:
    data = clean_pdf_notes(payload, page_count)
    with _write_lock:
        _atomic_write(pdf_notes_path(store, sid), data)
    return data


def pdf_path(store: SessionStore, sid: str) -> Path:
    return store.session_dir(sid) / "source.pdf"


def pdf_page_png(store: SessionStore, sid: str, page_number: int, zoom: float = 1.6) -> Path:
    cache = store.session_dir(sid) / "pdf_pages" / f"page-{page_number:04d}.png"
    if cache.is_file() and cache.stat().st_size > 100:
        return cache
    return render_pdf_page(pdf_path(store, sid), page_number, cache, zoom=zoom)


def clear_pdf_files(store: SessionStore, sid: str, *, remove_file: bool = True) -> None:
    d = store.session_dir(sid)
    for name in ("pdf_pages",):
        p = d / name
        if p.exists():
            try:
                import shutil

                shutil.rmtree(p, ignore_errors=True)
            except Exception:  # noqa: BLE001
                pass
    for name in ("pdf_notes.json",):
        try:
            (d / name).unlink(missing_ok=True)
        except OSError:
            pass
    if remove_file:
        try:
            (d / "source.pdf").unlink(missing_ok=True)
        except OSError:
            pass
