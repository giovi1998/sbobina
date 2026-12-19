"""Esportazione delle sbobine in TXT, SRT, VTT, Markdown e JSON."""

from __future__ import annotations

import json
from datetime import datetime
from html import escape

from .config import LANGUAGE_NAMES


def clock(seconds: float) -> str:
    """mm:ss (oppure hh:mm:ss per contenuti oltre l'ora)."""
    seconds = max(0.0, float(seconds or 0))
    total = int(round(seconds))
    h, rem = divmod(total, 3600)
    m, s = divmod(rem, 60)
    if h:
        return f"{h:d}:{m:02d}:{s:02d}"
    return f"{m:02d}:{s:02d}"


def _srt_time(seconds: float) -> str:
    total_ms = int(round(max(0.0, float(seconds or 0)) * 1000))
    h, rem = divmod(total_ms, 3_600_000)
    m, rem = divmod(rem, 60_000)
    s, ms = divmod(rem, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def _vtt_time(seconds: float) -> str:
    return _srt_time(seconds).replace(",", ".")


def _date_it(session: dict) -> str:
    raw = session.get("created_at") or ""
    try:
        dt = datetime.fromisoformat(raw)
        return dt.strftime("%d/%m/%Y, %H:%M")
    except Exception:  # noqa: BLE001
        return raw


def _language_name(code: str | None) -> str:
    if not code:
        return "—"
    return LANGUAGE_NAMES.get(code, code.upper())


def speaker_label(session: dict, speaker) -> str:
    """Nome leggibile dell'interlocutore (generico)."""
    if speaker is None:
        return ""
    names = session.get("speaker_names") or {}
    try:
        idx = int(speaker)
        key = str(idx)
        text = names.get(key) if isinstance(names, dict) else None
        return str(text or f"Interlocutore {idx + 1}")
    except (TypeError, ValueError):
        return str(speaker)


def transcript_text(session: dict, with_timestamps: bool = False) -> str:
    parts: list[str] = []
    for seg in session.get("segments") or []:
        text = (seg.get("text") or "").strip()
        if not text:
            continue
        prefix = ""
        if seg.get("speaker") is not None:
            prefix = speaker_label(session, seg.get("speaker")) + ": "
        if with_timestamps:
            parts.append(f"[{clock(seg.get('start', 0))}] {prefix}{text}")
        else:
            parts.append(prefix + text)
    return "\n\n".join(parts)


def export_txt(session: dict) -> str:
    head = [
        session.get("title") or "Sbobina",
        f"{_date_it(session)} · {clock(session.get('duration', 0))} · {_language_name(session.get('language'))}",
        "",
        "",
    ]
    return "\n".join(head) + transcript_text(session, with_timestamps=True) + "\n"


def export_srt(session: dict) -> str:
    lines: list[str] = []
    for i, seg in enumerate(session.get("segments") or [], start=1):
        text = (seg.get("text") or "").strip()
        if not text:
            continue
        start = float(seg.get("start", 0))
        end = max(start + 0.05, float(seg.get("end", start + 1)))
        lines.append(str(i))
        lines.append(f"{_srt_time(start)} --> {_srt_time(end)}")
        lines.append(text)
        lines.append("")
    return "\n".join(lines)


def export_vtt(session: dict) -> str:
    lines = ["WEBVTT", ""]
    for seg in session.get("segments") or []:
        text = (seg.get("text") or "").strip()
        if not text:
            continue
        start = float(seg.get("start", 0))
        end = max(start + 0.05, float(seg.get("end", start + 1)))
        lines.append(f"{_vtt_time(start)} --> {_vtt_time(end)}")
        lines.append(text)
        lines.append("")
    return "\n".join(lines)


def export_md(session: dict) -> str:
    title = session.get("title") or "Sbobina"
    out = [
        f"# {title}",
        "",
        f"*{_date_it(session)} · {clock(session.get('duration', 0))} · {_language_name(session.get('language'))}*",
        "",
    ]
    for seg in session.get("segments") or []:
        text = (seg.get("text") or "").strip()
        if not text:
            continue
        if seg.get("speaker") is not None:
            text = f"**{speaker_label(session, seg.get('speaker'))}:** {text}"
        out.append(f"**[{clock(seg.get('start', 0))}]** {text}")
        out.append("")
    return "\n".join(out)


def export_json(session: dict) -> str:
    payload = {
        "title": session.get("title"),
        "created_at": session.get("created_at"),
        "duration": session.get("duration"),
        "language": session.get("language"),
        "language_probability": session.get("language_probability"),
        "model": session.get("model"),
        "source": session.get("source"),
        "text": transcript_text(session),
        "word_count": session.get("word_count"),
        "segments": session.get("segments") or [],
    }
    if session.get("diarization"):
        payload["diarization"] = session.get("diarization")
    return json.dumps(payload, ensure_ascii=False, indent=2)


def export_full_html(session: dict, schema_svg: str = "") -> str:
    """Pagina HTML autonoma con schema a frecce, punti chiave e trascrizione."""
    title = escape(str(session.get("title") or "Sbobina"))
    meta = escape(
        f"{_date_it(session)} · {clock(session.get('duration', 0))} · "
        f"{_language_name(session.get('language'))} · {session.get('model') or ''}".strip(" ·")
    )
    schema_html = (
        f'<section class="schema"><h2>Schema a frecce</h2><div class="schema-wrap">{schema_svg}</div></section>'
        if schema_svg else ""
    )
    try:
        from .insights import key_points

        points = key_points(session)
    except Exception:  # noqa: BLE001
        points = []
    points_html = ""
    if points:
        items = "".join(
            f'<li><span class="kp-time">[{clock(k.get("start", 0))}]</span> {escape(str(k.get("text") or ""))}</li>'
            for k in points
        )
        points_html = f'<section class="points"><h2>Punti chiave</h2><ul>{items}</ul></section>'
    lines = []
    for seg in session.get("segments") or []:
        text = str(seg.get("text") or "").strip()
        if not text:
            continue
        speaker = ""
        if seg.get("speaker") is not None:
            speaker = f'<b class="speaker">{escape(speaker_label(session, seg.get("speaker")))}:</b> '
        lines.append(
            f'<p><a class="time" href="#t-{int(float(seg.get("start", 0)) or 0)}">[{clock(seg.get("start", 0))}]</a> {speaker}{escape(text)}</p>'
        )
    transcript_html = (
        '<section class="transcript"><h2>Trascrizione</h2>' + "".join(lines) + "</section>"
    )
    return f"""<!doctype html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title} — Sbobina</title>
<style>
  :root {{ --ink:#242018; --muted:#6f6555; --paper:#fcf9f0; --line:#e1d4b8; --accent:#c49a25; }}
  * {{ box-sizing:border-box; }}
  body {{ margin:0; background:var(--paper); color:var(--ink); font-family:'Segoe UI',Arial,sans-serif; line-height:1.65; }}
  main {{ max-width:1100px; margin:0 auto; padding:42px 28px 70px; }}
  header {{ border-bottom:2px solid var(--line); margin-bottom:26px; padding-bottom:18px; }}
  .brand {{ font-size:12px; letter-spacing:.18em; text-transform:uppercase; color:var(--muted); }}
  h1 {{ font-family:Georgia,'Times New Roman',serif; font-size:42px; line-height:1.15; margin:8px 0 10px; }}
  .meta {{ color:var(--muted); font-size:14px; }}
  h2 {{ font-family:Georgia,'Times New Roman',serif; font-size:28px; margin:38px 0 14px; border-bottom:1px solid var(--line); padding-bottom:8px; }}
  .schema-wrap {{ overflow:auto; background:#fffdf8; border:1px solid var(--line); border-radius:16px; padding:10px; }}
  .schema-wrap svg {{ display:block; width:100%; height:auto; min-width:900px; }}
  .points ul {{ padding-left:22px; }}
  .points li {{ margin:10px 0; }}
  .kp-time {{ font-variant-numeric:tabular-nums; color:#8a691b; font-weight:700; }}
  .transcript p {{ margin:0 0 13px; }}
  .time {{ color:#8a691b; text-decoration:none; font-weight:700; font-size:13px; font-variant-numeric:tabular-nums; }}
  footer {{ margin-top:42px; border-top:1px solid var(--line); padding-top:16px; color:var(--muted); font-size:12px; }}
  @media print {{ body {{ background:#fff; }} main {{ max-width:none; padding:0; }} .schema-wrap {{ break-inside:avoid; }} }}
</style>
</head>
<body><main>
<header><div class="brand">Sbobina · appunti dalla lezione</div><h1>{title}</h1><div class="meta">{meta}</div></header>
{schema_html}
{points_html}
{transcript_html}
<footer>Generato localmente con Sbobina · fonti: trascrizione automatica della lezione. Numeri, nomi e dettagli clinici vanno verificati sui materiali del docente.</footer>
</main></body></html>
"""


EXPORTERS = {
    "txt": (export_txt, "text/plain; charset=utf-8", "txt"),
    "srt": (export_srt, "application/x-subrip; charset=utf-8", "srt"),
    "vtt": (export_vtt, "text/vtt; charset=utf-8", "vtt"),
    "md": (export_md, "text/markdown; charset=utf-8", "md"),
    "json": (export_json, "application/json; charset=utf-8", "json"),
}


def export_content(session: dict, fmt: str) -> tuple[str, str, str]:
    fmt = (fmt or "txt").lower()
    if fmt not in EXPORTERS:
        raise ValueError(f"Formato di esportazione non supportato: {fmt}")
    fn, media_type, ext = EXPORTERS[fmt]
    return fn(session), media_type, ext


def safe_filename(title: str, ext: str) -> str:
    name = (title or "sbobina").strip()
    for ch in '<>:"/\\|?*\n\r\t':
        name = name.replace(ch, "_")
    name = name.strip(" .")[:90] or "sbobina"
    return f"{name}.{ext}"
