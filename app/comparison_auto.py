"""Confronto automatico locale tra la trascrizione e il PDF allegato.

È una bozza euristica, completamente offline: confronta le parole della
dispensa con le frasi dell'audio (somiglianza lessicale), non capisce il
significato. Il risultato ha la stessa forma di ``confronto_dati.json`` usata
dalla scheda Confronto, più un manifest dei file generati.
"""
from __future__ import annotations

import html
import json
import re
import shutil
import unicodedata
from pathlib import Path

from . import exports, insights, workspace
from .store import now_iso

FILE_REPORT_HTML = "confronto_automatico.html"
FILE_REPORT_MD = "confronto_automatico.md"
FILE_DISPENSA_TXT = "dispensa_testo.txt"
FILE_TRASC_TXT = "trascrizione_testo.txt"
FILE_DISPENSA_PDF = "dispensa_originale.pdf"

_STOP = set("""
a ad al alla alle allo anche che chi ci come con contro cui da dal dalla dalle dallo dei del della delle dello di e ed gli i il in io la le lei lo loro ma me mi ne negli nella nelle nello noi non o gli ho hai ha abbiamo avete hanno sei siamo siete sono sia stato stata stati state su sul sulla sulle suo sua loro tra fra tre tu un una uno vi voi vostra vostro questo questa questi queste quello quella quelli quelle cosa dove quando quanto quale quali perché piu molto poco ogni stesso stessa stessi stesse essere stato stata avere ancora dopo prima senza dentro fuori sopra sotto durante verso circa oltre fino
""".split())


class ComparisonAutoError(RuntimeError):
    pass


def _norm(text: str) -> str:
    s = unicodedata.normalize("NFKD", text or "")
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    return s.lower()


def _tokens(text: str) -> list[str]:
    raw = re.findall(r"[a-z0-9]+", _norm(text))
    return [w for w in raw if len(w) > 2 and w not in _STOP]


def _sig(text: str) -> set[str]:
    """Firma approssimativa: radice corta per assorbire singolari/plurali."""
    out = set()
    for w in _tokens(text):
        out.add(w[:6] if len(w) >= 7 else w)
    return out


def _score(a: set[str], b: set[str]) -> float:
    if not a or not b:
        return 0.0
    inter = len(a & b)
    if not inter:
        return 0.0
    dice = 2.0 * inter / (len(a) + len(b))
    containment = 0.9 * inter / min(len(a), len(b))
    return max(dice, containment)


def _short(text: str, limit: int = 90) -> str:
    text = re.sub(r"\s+", " ", text or "").strip()
    if len(text) <= limit:
        return text
    return text[: limit - 1].rstrip() + "…"


def _clock(seconds: float) -> str:
    total = max(0, int(round(float(seconds or 0))))
    return f"{total // 60:02d}:{total % 60:02d}"


def _pdf_sentences(pages: list[str]) -> list[dict]:
    out: list[dict] = []
    seen: set[frozenset[str]] = set()
    for page_no, page_text in enumerate(pages, start=1):
        text = re.sub(r"-\s*\n\s*", "", page_text or "")
        text = re.sub(r"\s+", " ", text).strip()
        if not text:
            continue
        for piece in re.split(r"(?<=[.!?])\s+|\s*[•▪·]\s*", text):
            piece = piece.strip(" \t-–—")
            if not piece or len(_tokens(piece)) < 3:
                continue
            if len(piece) > 900:
                piece = piece[:899].rsplit(" ", 1)[0] + "…"
            sig = frozenset(_sig(piece))
            if sig in seen:
                continue
            seen.add(sig)
            out.append({"text": piece, "page": page_no, "sig": sig})
    return out


def _transcript_units(session: dict) -> list[dict]:
    try:
        units = insights._sentence_units(session)  # type: ignore[attr-defined]
    except Exception:
        units = []
    if not units:
        units = [
            {
                "text": str(s.get("text") or "").strip(),
                "start": float(s.get("start") or 0),
                "end": float(s.get("end") or 0),
                "index": i,
                "segments": [i],
            }
            for i, s in enumerate(session.get("segments") or [])
            if str(s.get("text") or "").strip()
        ]
    out = []
    for u in units:
        text = str(u.get("text") or "").strip()
        if len(_tokens(text)) < 3:
            continue
        out.append({**u, "text": text, "sig": _sig(text)})
    return out


def _importance(text: str) -> int:
    try:
        return sum(w for _label, w, rx in insights._COMPILED if rx.search(text))
    except Exception:
        return 0


def _build_data(session: dict, pages: list[str]) -> dict:
    sentences = _pdf_sentences(pages)
    units = _transcript_units(session)
    if not sentences:
        raise ComparisonAutoError("Il PDF non contiene testo selezionabile da confrontare.")
    if not units:
        raise ComparisonAutoError("La sbobina non contiene abbastanza trascrizione da confrontare.")

    # Per ogni frase della dispensa: miglior frase della trascrizione.
    pdf_best: list[tuple[float, int]] = []
    for p in sentences:
        best_s, best_i = 0.0, -1
        for i, u in enumerate(units):
            s = _score(p["sig"], u["sig"])
            if s > best_s:
                best_s, best_i = s, i
        pdf_best.append((best_s, best_i))

    # Per ogni frase della trascrizione: migliore corrispondenza nella dispensa.
    unit_best: list[tuple[float, int]] = []
    for i, u in enumerate(units):
        best_s, best_p = 0.0, -1
        for j, p in enumerate(sentences):
            s = _score(u["sig"], p["sig"])
            if s > best_s:
                best_s, best_p = s, j
        unit_best.append((best_s, best_p))

    conferme = []
    seen_units: set[int] = set()
    for j, p in enumerate(sentences):
        sc, i = pdf_best[j]
        if sc < 0.42 or i < 0:
            continue
        if i in seen_units:
            continue
        seen_units.add(i)
        u = units[i]
        conferme.append((sc, {
            "titolo": _short(p["text"], 82),
            "dettaglio": "Dispensa e audio trattano lo stesso punto. Audio: «" + _short(u["text"], 300) + "»",
            "timestamp": _clock(u.get("start", 0)),
            "pagina_dispensa": p["page"],
        }))
    conferme.sort(key=lambda x: -x[0])
    conferme_list = [x[1] for x in conferme[:12]]

    solo = []
    for j, p in enumerate(sentences):
        sc, _i = pdf_best[j]
        if sc <= 0.23:
            solo.append({"titolo": _short(p["text"], 82), "dettaglio": p["text"], "pagina_dispensa": p["page"], "tokens": len(p["sig"])})
    solo.sort(key=lambda x: -x["tokens"])
    solo_list = [{k: v for k, v in x.items() if k != "tokens"} for x in solo[:12]]

    aggiunte = []
    for i, u in enumerate(units):
        sc, _j = unit_best[i]
        if sc < 0.30:
            aggiunte.append((sc, _importance(u["text"]), i, u))
    aggiunte.sort(key=lambda x: (-x[1], -len(x[3]["sig"]), x[2]))
    aggiunte_list = [
        {
            "titolo": _short(u["text"], 78),
            "dettaglio": u["text"],
            "timestamp": _clock(u.get("start", 0)),
            "pagina_dispensa": (sentences[p]["page"] if p >= 0 else ""),
            "fiducia": "bozza automatica",
        }
        for _sc, _imp, _i, u in aggiunte[:12]
        for p in [unit_best[_i][1]]
    ]

    differenze = []
    num_re = re.compile(r"\b\d+(?:[.,]\d+)?\b")
    for j, p in enumerate(sentences):
        sc, i = pdf_best[j]
        if sc < 0.25 or i < 0:
            continue
        u = units[i]
        a, b = num_re.findall(u["text"]), num_re.findall(p["text"])
        if a and b and set(a) != set(b):
            differenze.append({
                "tema": "Possibile differenza numerica",
                "audio": "«" + _short(u["text"], 280) + "»",
                "dispensa": "«" + _short(p["text"], 280) + "»",
                "timestamp": _clock(u.get("start", 0)),
                "pagina_dispensa": p["page"],
                "nota": f"Numeri diversi: audio {', '.join(a[:4])} / dispensa {', '.join(b[:4])}. Da verificare ascoltando.",
            })
        if len(differenze) >= 5:
            break

    return {
        "meta": {
            "titolo": session.get("title") or "",
            "docente": "",
            "data": (session.get("created_at") or "")[:10],
            "sessione_id": session.get("id"),
            "dispensa": (session.get("pdf") or {}).get("name") or "PDF allegato",
            "automatico": True,
            "metodo": "Confronto automatico locale: somiglianza lessicale offline, da verificare. Non è una verifica umana né un modello AI.",
            "nota": "Bozza automatica: possibili falsi positivi e omissioni. Le pagine si riferiscono al PDF allegato.",
            "frasi_dispensa": len(sentences),
            "frasi_trascrizione": len(units),
            "updated_at": now_iso(),
        },
        "aggiunte_audio": aggiunte_list,
        "differenze": differenze,
        "solo_dispense": solo_list,
        "conferme": conferme_list,
    }


def _report_md(data: dict) -> str:
    meta = data.get("meta") or {}
    lines = [
        "# Confronto automatico — " + (meta.get("titolo") or "Sbobina"),
        "",
        "_" + str(meta.get("metodo") or "") + "_",
        "",
        f"- Aggiunte dall'audio: **{len(data.get('aggiunte_audio') or [])}**",
        f"- Differenze da verificare: **{len(data.get('differenze') or [])}**",
        f"- Argomenti solo nella dispensa: **{len(data.get('solo_dispense') or [])}**",
        f"- Conferme: **{len(data.get('conferme') or [])}**",
        "",
        "## Aggiunte dall'audio",
        "",
    ]
    for x in data.get("aggiunte_audio") or []:
        lines += [f"- **{x.get('timestamp') or ''}** {x.get('titolo') or ''}", ""]
        lines.append("  " + (x.get("dettaglio") or ""))
        lines.append("")
    lines += ["## Differenze da verificare", ""]
    for x in data.get("differenze") or []:
        lines += [f"### {x.get('tema') or ''} — p. {x.get('pagina_dispensa') or ''} · {x.get('timestamp') or ''}",
                  "- Audio: " + (x.get("audio") or ""), "- Dispensa: " + (x.get("dispensa") or ""),
                  "- Nota: " + (x.get("nota") or ""), ""]
    lines += ["## Argomenti solo nella dispensa", ""]
    for x in data.get("solo_dispense") or []:
        lines += [f"- **p. {x.get('pagina_dispensa') or ''}** {x.get('titolo') or ''}", ""]
    lines += ["## Conferme", ""]
    for x in data.get("conferme") or []:
        lines += [f"- **{x.get('timestamp') or ''}** · p. {x.get('pagina_dispensa') or ''} — {x.get('titolo') or ''}", ""]
    return "\n".join(lines).strip() + "\n"


def _report_html(data: dict) -> str:
    meta = data.get("meta") or {}
    def esc(x) -> str:
        return html.escape(str(x or ""))
    def cards(items, kind):
        out = []
        for i, x in enumerate(items, 1):
            out.append(f'<article class="card {kind}"><div class="num">{i:02d}</div><h3>{esc(x.get("titolo") or x.get("tema") or "")}</h3>')
            if kind == "diff":
                out.append(f'<p class="meta">audio {esc(x.get("timestamp"))} · dispensa p. {esc(x.get("pagina_dispensa"))}</p>')
                out.append(f'<p><b>Audio:</b> {esc(x.get("audio"))}</p><p><b>Dispensa:</b> {esc(x.get("dispensa"))}</p><p>{esc(x.get("nota"))}</p>')
            elif kind == "same":
                out.append(f'<p class="meta">audio {esc(x.get("timestamp"))} · dispensa p. {esc(x.get("pagina_dispensa"))}</p><p>{esc(x.get("dettaglio"))}</p>')
            elif kind == "only":
                out.append(f'<p class="meta">dispensa p. {esc(x.get("pagina_dispensa"))}</p><p>{esc(x.get("dettaglio"))}</p>')
            else:
                out.append(f'<p class="meta">audio {esc(x.get("timestamp"))} · {esc(x.get("fiducia"))}</p><p>{esc(x.get("dettaglio"))}</p>')
            out.append("</article>")
        return "".join(out) or '<p class="empty">Nessuna voce in questa categoria.</p>'
    return f"""<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Confronto automatico — {esc(meta.get('titolo'))}</title>
<style>body{{font-family:Segoe UI,Arial,sans-serif;margin:0;background:#fcf9f0;color:#242018;line-height:1.55}}main{{max-width:1050px;margin:auto;padding:38px 24px 70px}}h1{{font-family:Georgia,serif;font-size:36px}}h2{{font-family:Georgia,serif;border-bottom:2px solid #e1d4b8;padding-bottom:7px;margin-top:34px}}.lead{{background:#fff3cf;border:1px solid #e3c370;border-radius:12px;padding:12px 16px}}.grid{{display:grid;grid-template-columns:repeat(auto-fit,minmax(270px,1fr));gap:12px}}.card{{background:white;border:1px solid #e1d4b8;border-radius:12px;padding:14px 16px}}.card h3{{margin:4px 0 6px;font-size:17px}}.card p{{margin:5px 0}}.num{{font-size:11px;color:#7c6b4d;font-weight:bold}}.meta{{font-size:12px;color:#6f6555}}.add{{border-left:4px solid #6c9a4f}}.diff{{border-left:4px solid #e59631}}.only{{border-left:4px solid #9a88bd}}.same{{border-left:4px solid #b9ad95}}.empty{{color:#6f6555}}.foot{{margin-top:30px;font-size:12px;color:#6f6555}}</style></head><body><main>
<h1>Confronto automatico</h1><p>{esc(meta.get('titolo'))}</p><p class="lead">{esc(meta.get('metodo'))} {esc(meta.get('nota'))}</p>
<p>Dispensa: {esc(meta.get('dispensa'))} · frasi PDF {esc(meta.get('frasi_dispensa'))} · unità audio {esc(meta.get('frasi_trascrizione'))}</p>
<h2>Aggiunte dall'audio ({len(data.get('aggiunte_audio') or [])})</h2><div class="grid">{cards(data.get('aggiunte_audio') or [], 'add')}</div>
<h2>Differenze da verificare ({len(data.get('differenze') or [])})</h2><div class="grid">{cards(data.get('differenze') or [], 'diff')}</div>
<h2>Argomenti solo nella dispensa ({len(data.get('solo_dispense') or [])})</h2><div class="grid">{cards(data.get('solo_dispense') or [], 'only')}</div>
<h2>Conferme ({len(data.get('conferme') or [])})</h2><div class="grid">{cards(data.get('conferme') or [], 'same')}</div>
<p class="foot">Generato localmente da Sbobina — confronto lessicale automatico, {esc(meta.get('updated_at'))}. Verificare sempre sull'audio e sul PDF.</p>
</main></body></html>"""


def generate(store, sid: str) -> dict:
    """Crea il confronto automatico per una sessione con PDF allegato."""
    session = store.get(sid)
    if not session:
        raise ComparisonAutoError("Sbobina non trovata")
    if not session.get("pdf"):
        raise ComparisonAutoError("Carica prima un PDF nella scheda PDF della sbobina.")
    pdf_src = store.session_dir(sid) / "source.pdf"
    if not pdf_src.exists():
        raise ComparisonAutoError("Il PDF allegato non è disponibile.")
    pages = workspace.extract_pdf_text_pages(pdf_src)
    data = _build_data(session, pages)
    cdir = store.session_dir(sid) / "confronto"
    cdir.mkdir(parents=True, exist_ok=True)
    # manifest per file_list(): file leggibili dalla scheda Confronto
    data["files"] = [
        {"key": "report_html", "filename": FILE_REPORT_HTML, "label": "Report del confronto (HTML)",
         "description": "Confronto automatico colorato: aggiunte dall’audio, differenze, argomenti solo nella dispensa, conferme.", "media_type": "text/html; charset=utf-8"},
        {"key": "report_md", "filename": FILE_REPORT_MD, "label": "Report del confronto (Markdown)",
         "description": "Lo stesso confronto automatico in testo Markdown.", "media_type": "text/markdown; charset=utf-8"},
        {"key": "data_json", "filename": "confronto_dati.json", "label": "Dati del confronto (JSON)",
         "description": "Le voci e i riferimenti a pagine e timestamp in formato strutturato.", "media_type": "application/json; charset=utf-8"},
        {"key": "dispensa_originale", "filename": FILE_DISPENSA_PDF, "label": "Dispensa originale (PDF)",
         "description": "Il PDF allegato alla sbobina, copiato nel confronto.", "media_type": "application/pdf"},
        {"key": "trascrizione_txt", "filename": FILE_TRASC_TXT, "label": "Trascrizione con timestamp (TXT)",
         "description": "La lezione in testo, con minuti e secondi.", "media_type": "text/plain; charset=utf-8"},
        {"key": "dispensa_txt", "filename": FILE_DISPENSA_TXT, "label": "Testo della dispensa (TXT)",
         "description": "Il testo estratto dal PDF, pagina per pagina.", "media_type": "text/plain; charset=utf-8"},
    ]
    shutil.copyfile(pdf_src, cdir / FILE_DISPENSA_PDF)
    (cdir / FILE_REPORT_HTML).write_text(_report_html(data), encoding="utf-8")
    (cdir / FILE_REPORT_MD).write_text(_report_md(data), encoding="utf-8")
    (cdir / FILE_DISPENSA_TXT).write_text(
        "\n\n".join(f"--- Pagina {i} ---\n{t}" for i, t in enumerate(pages, 1)), encoding="utf-8"
    )
    (cdir / FILE_TRASC_TXT).write_text(exports.transcript_text(session, with_timestamps=True), encoding="utf-8")
    (cdir / "confronto_dati.json").write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    return data
