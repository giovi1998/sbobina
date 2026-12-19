"""Contesto pronto per un'AI: trascrizione, documento, PDF, punti chiave.

Usato da `python -m app.cli context`, dall'endpoint `/api/sessions/{sid}/context`
e dalla voce «Contesto per AI» del menu Esporta.
"""
from __future__ import annotations

import re
from html.parser import HTMLParser
from typing import Any

from . import APP_VERSION, exports, insights, workspace
from .store import SessionStore, now_iso

AI_INSTRUCTIONS = (
    "Sei un assistente di studio. Ricevi il contesto completo di una lezione "
    "trascritta con Sbobina: trascrizione con tempi, documento modificato "
    "dall'utente, eventuale PDF annotato e Punti chiave automatici. Produci in "
    "italiano: (1) uno schema ad albero o mappa concettuale in Markdown; "
    "(2) un riassunto per punti; (3) definizioni, formule e date da ricordare; "
    "(4) cinque domande di autoverifica con risposta. Usa solo le informazioni "
    "del contesto e, se manca qualcosa, segnalalo senza inventare."
)


class _HTMLToText(HTMLParser):
    """Converte l'HTML del documento in testo leggibile (titoli con #, elenchi con -)."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []
        self._skip = 0

    def handle_starttag(self, tag: str, attrs) -> None:  # noqa: ANN001
        if tag in ("script", "style"):
            self._skip += 1
            return
        if self._skip:
            return
        if tag in ("h1", "h2", "h3", "h4"):
            self.parts.append("\n\n" + "#" * int(tag[1]) + " ")
        elif tag in ("p", "div", "blockquote", "section", "br", "tr"):
            self.parts.append("\n")
        elif tag == "li":
            self.parts.append("\n- ")
        elif tag == "img":
            alt = dict(attrs).get("alt") or "immagine"
            self.parts.append(f"\n[immagine: {alt}]\n")

    def handle_startendtag(self, tag: str, attrs) -> None:  # noqa: ANN001
        self.handle_starttag(tag, attrs)
        if tag in ("script", "style"):
            self.handle_endtag(tag)

    def handle_endtag(self, tag: str) -> None:
        if tag in ("script", "style"):
            self._skip = max(0, self._skip - 1)
            return
        if self._skip:
            return
        if tag in ("h1", "h2", "h3", "h4", "p", "blockquote", "li", "div"):
            self.parts.append("\n")

    def handle_data(self, data: str) -> None:
        if not self._skip:
            self.parts.append(data)

    def text(self) -> str:
        raw = "".join(self.parts)
        raw = re.sub(r"[ \t]+\n", "\n", raw)
        raw = re.sub(r"\n{3,}", "\n\n", raw)
        return raw.strip()


def html_to_text(value: str) -> str:
    parser = _HTMLToText()
    try:
        parser.feed(str(value or ""))
        parser.close()
    except Exception:  # noqa: BLE001
        return re.sub(r"<[^>]+>", " ", str(value or ""))
    return parser.text()


def _clock(seconds: Any) -> str:
    try:
        value = float(seconds or 0)
    except (TypeError, ValueError):
        value = 0.0
    return exports.clock(value)


def build_context(store: SessionStore, sid: str) -> dict:
    """Costruisce il contesto completo (dict JSON-serializzabile) di una sessione."""
    session = store.get(sid)
    if session is None:
        raise KeyError(sid)
    notes = workspace.load_notes(store, sid, session)
    notes_html = notes.get("html") or ""
    pdf_info: dict | None = None
    if session.get("pdf"):
        meta = session.get("pdf") or {}
        page_count = int(meta.get("pages") or 0)
        pages_text: list[str] = []
        try:
            pages_text = workspace.extract_pdf_text_pages(workspace.pdf_path(store, sid))
        except Exception:  # noqa: BLE001
            pages_text = []
        annotations: dict[str, list[str]] = {}
        try:
            raw_notes = workspace.load_pdf_notes(store, sid).get("pages") or {}
            for page_key, page_data in raw_notes.items():
                texts: list[str] = []
                for item in (page_data or {}).get("texts") or []:
                    tx = str(item.get("text") or "").strip()
                    if tx:
                        texts.append(tx)
                if texts:
                    annotations[str(page_key)] = texts
        except Exception:  # noqa: BLE001
            annotations = {}
        pdf_info = {
            "name": meta.get("name") or "allegato.pdf",
            "page_count": page_count,
            "pages": [
                {"page": i + 1, "text": (pages_text[i] if i < len(pages_text) else "").strip()}
                for i in range(max(page_count, len(pages_text)))
            ],
            "annotations": annotations,
        }
    segments = session.get("segments") or []
    transcript_segments = [
        {
            "index": i,
            "start": float(seg.get("start") or 0),
            "end": float(seg.get("end") or 0),
            "text": str(seg.get("text") or "").strip(),
            "speaker": seg.get("speaker"),
        }
        for i, seg in enumerate(segments)
        if str(seg.get("text") or "").strip()
    ]
    payload: dict[str, Any] = {
        "app": "Sbobina",
        "version": APP_VERSION,
        "generated_at": now_iso(),
        "session": {
            "id": session.get("id"),
            "title": session.get("title") or "",
            "subject": session.get("subject") or "",
            "tags": list(session.get("tags") or []),
            "created_at": session.get("created_at"),
            "updated_at": session.get("updated_at"),
            "duration": session.get("duration"),
            "language": session.get("language") or "",
            "language_probability": session.get("language_probability"),
            "model": session.get("model"),
            "source": session.get("source") or {},
            "word_count": session.get("word_count"),
            "audio_enhance": session.get("audio_enhance"),
            "diarization": session.get("diarization"),
        },
        "instructions": AI_INSTRUCTIONS,
        "keypoints": insights.key_points(session),
        "transcript": {
            "text": exports.transcript_text(session),
            "with_timestamps": exports.transcript_text(session, with_timestamps=True),
            "segments": transcript_segments,
        },
        "document": {
            "html": notes_html,
            "text": html_to_text(notes_html),
            "strokes_count": len(notes.get("strokes") or []),
        },
        "pdf": pdf_info,
    }
    return payload


def context_to_markdown(payload: dict) -> str:
    """Renderizza il contesto in Markdown pronto da dare a un'AI."""
    sess = payload.get("session") or {}
    lines: list[str] = [f"# Contesto Sbobina — {sess.get('title') or 'Sbobina'}", ""]
    lines.append("> Generato da Sbobina per un assistente AI. Contiene trascrizione, documento dell'utente, testo del PDF e Punti chiave.")
    lines.append("")
    lines.append("## Dati della lezione")
    lines.append(f"- **Titolo:** {sess.get('title') or ''}")
    if sess.get("subject"):
        lines.append(f"- **Materia:** {sess['subject']}")
    if sess.get("tags"):
        lines.append(f"- **Tag:** {', '.join(str(t) for t in sess['tags'])}")
    if sess.get("created_at"):
        lines.append(f"- **Data:** {sess['created_at']}")
    lines.append(f"- **Durata:** {_clock(sess.get('duration'))}")
    if sess.get("language"):
        lines.append(f"- **Lingua:** {sess['language']}")
    if sess.get("model"):
        lines.append(f"- **Modello:** {sess['model']}")
    lines.append(f"- **Sessione:** `{sess.get('id') or ''}`")
    lines.append("")

    lines.append("## Istruzioni per l'AI")
    lines.append("")
    lines.append(payload.get("instructions") or AI_INSTRUCTIONS)
    lines.append("")

    lines.append("## Punti chiave (riconosciuti automaticamente)")
    lines.append("")
    kps = payload.get("keypoints") or []
    if kps:
        for k in kps:
            reasons = ", ".join(k.get("reasons") or [])
            lines.append(f"- **[{_clock(k.get('start'))}]** {k.get('text') or ''} _(parole spia: {reasons})_")
    else:
        lines.append("_Nessuna frase segnalata automaticamente con le parole spia._")
    lines.append("")

    lines.append("## Trascrizione (con tempi)")
    lines.append("")
    transcript = payload.get("transcript") or {}
    segments = transcript.get("segments") or []
    if segments:
        for seg in segments:
            lines.append(f"**[{_clock(seg.get('start'))}]** {seg.get('text') or ''}")
            lines.append("")
    else:
        lines.append((transcript.get("text") or "").strip() or "_Trascrizione vuota._")
        lines.append("")

    lines.append("## Documento dell'utente")
    lines.append("")
    doc = payload.get("document") or {}
    lines.append((doc.get("text") or "").strip() or "_Documento vuoto._")
    lines.append("")

    pdf = payload.get("pdf")
    if pdf:
        lines.append(f"## PDF allegato — {pdf.get('name') or 'allegato.pdf'} ({pdf.get('page_count') or 0} pagine)")
        lines.append("")
        annotations = pdf.get("annotations") or {}
        if annotations:
            lines.append("### Annotazioni dell'utente sul PDF")
            lines.append("")
            for page in sorted(annotations, key=lambda x: (len(str(x)), str(x))):
                for text in annotations[page]:
                    lines.append(f"- (pagina {page}) {text}")
            lines.append("")
        for item in pdf.get("pages") or []:
            body = (item.get("text") or "").strip()
            lines.append(f"### Pagina {item.get('page')}")
            lines.append("")
            lines.append(body if body else "_Nessun testo estraibile (potrebbe essere una scansione)._")
            lines.append("")
    return "\n".join(lines).rstrip() + "\n"


def context_to_outline(payload: dict) -> str:
    """Bozza estrattiva di schema di studio, senza chiamare un'AI."""
    sess = payload.get("session") or {}
    lines: list[str] = [f"# Schema di studio — {sess.get('title') or 'Sbobina'}", ""]
    if sess.get("subject"):
        lines.append(f"**Materia:** {sess['subject']}  ")
    if sess.get("tags"):
        lines.append(f"**Tag:** {', '.join(str(t) for t in sess['tags'])}  ")
    lines.append(f"**Durata:** {_clock(sess.get('duration'))} · **Lingua:** {sess.get('language') or '—'}")
    lines.append("")
    lines.append("## Punti chiave")
    lines.append("")
    kps = payload.get("keypoints") or []
    if kps:
        for k in kps:
            lines.append(f"- [{_clock(k.get('start'))}] {k.get('text') or ''}")
    else:
        lines.append("- _Nessuna parola spia trovata: scegli tu le frasi più importanti dalla scaletta._")
    lines.append("")
    lines.append("## Scaletta della lezione")
    lines.append("")
    for seg in (payload.get("transcript") or {}).get("segments") or []:
        lines.append(f"- [{_clock(seg.get('start'))}] {seg.get('text') or ''}")
    annotations = ((payload.get("pdf") or {}).get("annotations") or {})
    if annotations:
        lines.append("")
        lines.append("## Appunti presi sul PDF")
        lines.append("")
        for page in sorted(annotations, key=lambda x: (len(str(x)), str(x))):
            for text in annotations[page]:
                lines.append(f"- (pagina {page}) {text}")
    lines.append("")
    lines.append("---")
    lines.append("_Bozza estrattiva locale di Sbobina: ordina e riscrive i contenuti senza sintetizzarli. Per una vera mappa concettuale, passa il contesto (`sbobina context`) a un'AI._")
    return "\n".join(lines).rstrip() + "\n"
