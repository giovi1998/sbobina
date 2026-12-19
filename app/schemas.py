"""Schemi a frecce per sessione: modello JSON editabile + rendering SVG.

Il modello è salvato in ``sessions/<sid>/schema.json`` ed è composto da
riquadri (nodes), frecce (edges), testi liberi (texts) e dall'ordine di
disegno (ops). La app lo modifica tramite l'editor della scheda Schema e lo
esporta in SVG o dentro la Sbobina completa HTML.
"""
from __future__ import annotations

import json
import os
import textwrap
from datetime import datetime
from html import escape
from pathlib import Path

FONT = "'Segoe UI', Arial, sans-serif"
SERIF = "Georgia, 'Times New Roman', serif"
INK = "#242018"
MUTED = "#6f6555"
LINE = "#d3c7ae"
PAPER = "#fcf9f0"

STYLES = {
    "plain": ("#fffdf7", LINE, INK),
    "accent": ("#f8e7a0", "#e0b83f", INK),
    "warm": ("#fdeee3", "#e0b692", INK),
    "green": ("#e9f2e2", "#a9c799", INK),
    "blue": ("#e8f0f9", "#a6bfd8", INK),
    "dark": ("#26221b", "#26221b", "#fbf6e8"),
    "grey": ("#f0ede5", "#d3ccbe", INK),
}


class SchemaError(ValueError):
    """Modello di schema non valido."""


def _now_iso() -> str:
    return datetime.now().astimezone().isoformat(timespec="seconds")


def schema_path(store, sid: str) -> Path:
    return store.session_dir(sid) / "schema.json"


def load(store, sid: str) -> dict | None:
    """Restituisce il modello dello schema (None se la sessione non ne ha)."""
    path = schema_path(store, sid)
    if not path.exists():
        return None
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc:  # noqa: BLE001
        raise SchemaError("Il file dello schema non è leggibile") from exc
    return normalize_model(raw)


def save(store, sid: str, model: dict) -> dict:
    """Valida, normalizza e salva il modello dello schema della sessione."""
    normalized = normalize_model(model)
    normalized["updated_at"] = _now_iso()
    path = schema_path(store, sid)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + f".{os.getpid()}.tmp")
    tmp.write_text(json.dumps(normalized, ensure_ascii=False, indent=1), encoding="utf-8")
    os.replace(tmp, path)
    return normalized


def _text(value, name: str, maxlen: int) -> str:
    if value is None:
        return ""
    if not isinstance(value, str):
        raise SchemaError(f"{name}: testo non valido")
    value = value.replace("\r\n", "\n").replace("\r", "\n")
    if len(value) > maxlen:
        raise SchemaError(f"{name}: troppo lungo (massimo {maxlen} caratteri)")
    return value


def _num(value, name: str, lo: float, hi: float) -> float:
    try:
        v = float(value)
    except (TypeError, ValueError) as exc:
        raise SchemaError(f"{name}: numero non valido") from exc
    if not (lo <= v <= hi):
        raise SchemaError(f"{name}: fuori intervallo")
    return round(v, 2)


def normalize_model(model: dict) -> dict:
    """Ricostruisce un modello pulito, rifiutando valori fuori misura."""
    if not isinstance(model, dict):
        raise SchemaError("Schema non valido")
    w = int(_num(model.get("w", 1560), "larghezza", 600, 2400))
    h = int(_num(model.get("h", 1000), "altezza", 400, 2600))
    title = _text(model.get("title", ""), "titolo", 160).strip()
    subtitle = _text(model.get("subtitle", ""), "sottotitolo", 400).strip()
    year = _text(model.get("year", "data di esempio"), "anno", 60).strip()

    raw_nodes = model.get("nodes")
    if not isinstance(raw_nodes, list) or len(raw_nodes) > 100:
        raise SchemaError("Riquadri dello schema non validi")
    nodes = []
    for idx, raw in enumerate(raw_nodes):
        if not isinstance(raw, dict):
            raise SchemaError(f"Riquadro {idx + 1}: non valido")
        lines = raw.get("lines") or []
        if not isinstance(lines, list) or len(lines) > 30:
            raise SchemaError(f"Riquadro {idx + 1}: righe non valide")
        kind = raw.get("kind") if raw.get("kind") in STYLES else "plain"
        nodes.append(
            {
                "x": _num(raw.get("x", 0), "x", 0, w),
                "y": _num(raw.get("y", 0), "y", 0, h),
                "w": _num(raw.get("w", 100), "larghezza riquadro", 20, w),
                "h": _num(raw.get("h", 40), "altezza riquadro", 20, h),
                "title": _text(raw.get("title", ""), "titolo riquadro", 300),
                "lines": [_text(x, "riga del riquadro", 600) for x in lines],
                "kind": kind,
                "title_size": _num(raw.get("title_size", 16), "dimensione titolo", 8, 60),
                "body_size": _num(raw.get("body_size", 13.5), "dimensione testo", 6, 40),
                "center": bool(raw.get("center")),
                "title_serif": bool(raw.get("title_serif")),
            }
        )

    raw_edges = model.get("edges") or []
    if not isinstance(raw_edges, list) or len(raw_edges) > 300:
        raise SchemaError("Frecce dello schema non valide")
    edges = []
    for idx, raw in enumerate(raw_edges):
        if not isinstance(raw, dict):
            raise SchemaError(f"Freccia {idx + 1}: non valida")
        pts = raw.get("points")
        if not isinstance(pts, list) or len(pts) < 2 or len(pts) > 12:
            raise SchemaError(f"Freccia {idx + 1}: punti non validi")
        points = []
        for pt in pts:
            if not isinstance(pt, (list, tuple)) or len(pt) != 2:
                raise SchemaError(f"Freccia {idx + 1}: coordinate non valide")
            points.append([_num(pt[0], "x freccia", 0, w), _num(pt[1], "y freccia", 0, h)])
        lp = raw.get("label_pos")
        if lp is not None:
            if not isinstance(lp, (list, tuple)) or len(lp) != 2:
                raise SchemaError(f"Freccia {idx + 1}: posizione etichetta non valida")
            lp = [_num(lp[0], "x etichetta", 0, w), _num(lp[1], "y etichetta", 0, h)]
        edges.append(
            {
                "points": points,
                "color": _text(raw.get("color", "#8d7a5b"), "colore freccia", 30) or "#8d7a5b",
                "width": _num(raw.get("width", 3), "spessore freccia", 0.5, 12),
                "dashed": bool(raw.get("dashed")),
                "label": _text(raw.get("label", ""), "etichetta freccia", 120),
                "label_pos": lp,
                "label_color": raw.get("label_color"),
            }
        )

    raw_texts = model.get("texts") or []
    if not isinstance(raw_texts, list) or len(raw_texts) > 200:
        raise SchemaError("Testi dello schema non validi")
    texts = []
    for idx, raw in enumerate(raw_texts):
        if not isinstance(raw, dict):
            raise SchemaError(f"Testo {idx + 1}: non valido")
        fam = raw.get("family") or FONT
        if not isinstance(fam, str) or len(fam) > 120:
            raise SchemaError(f"Testo {idx + 1}: carattere non valido")
        anchor = raw.get("anchor") if raw.get("anchor") in ("start", "middle", "end") else "start"
        texts.append(
            {
                "x": _num(raw.get("x", 0), "x testo", 0, w),
                "y": _num(raw.get("y", 0), "y testo", 0, h),
                "value": _text(raw.get("value", ""), "valore testo", 800),
                "size": _num(raw.get("size", 14), "dimensione testo", 6, 80),
                "color": _text(raw.get("color", MUTED), "colore testo", 30) or MUTED,
                "weight": _text(str(raw.get("weight", "400")), "peso testo", 8) or "400",
                "anchor": anchor,
                "italic": bool(raw.get("italic")),
                "family": fam,
            }
        )

    ops_raw = model.get("ops")
    ops: list[list] = []
    if isinstance(ops_raw, list):
        for op in ops_raw:
            if not isinstance(op, (list, tuple)) or len(op) != 2:
                continue
            kind, idx = op
            if kind == "node" and isinstance(idx, int) and 0 <= idx < len(nodes):
                ops.append(["node", idx])
            elif kind == "edge" and isinstance(idx, int) and 0 <= idx < len(edges):
                ops.append(["edge", idx])
            elif kind == "text" and isinstance(idx, int) and 0 <= idx < len(texts):
                ops.append(["text", idx])
    if not ops:
        ops = [["node", i] for i in range(len(nodes))]
        ops += [["edge", i] for i in range(len(edges))]
        ops += [["text", i] for i in range(len(texts))]

    return {
        "title": title,
        "subtitle": subtitle,
        "year": year,
        "w": w,
        "h": h,
        "nodes": nodes,
        "edges": edges,
        "texts": texts,
        "ops": ops,
        "footer_text": _text(model.get("footer_text", ""), "nota a piè", 800),
        "updated_at": _text(model.get("updated_at", ""), "data modifica", 80),
    }


def _head(model: dict) -> str:
    w = model["w"]
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{model['h']}" viewBox="0 0 {w} {model['h']}" font-family="{FONT}">
<defs>
  <marker id="arrow" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#8d7a5b"/></marker>
</defs>
<rect x="0" y="0" width="{w}" height="{model['h']}" fill="{PAPER}"/>
<rect x="0" y="0" width="{w}" height="92" fill="#fff7df"/>
<rect x="0" y="90" width="{w}" height="2" fill="#e7d9b8"/>
<text x="44" y="47" font-family="{SERIF}" font-size="34" font-weight="700" fill="{INK}">{escape(model['title'])}</text>
<text x="46" y="76" font-size="14.5" fill="{MUTED}">{escape(model['subtitle'])} · {escape(model['year'])} · Sbobina</text>
<text x="{w - 42}" y="48" text-anchor="end" font-family="{SERIF}" font-size="28" font-style="italic" fill="#c9a43e">schema</text>
"""


def _box(node: dict) -> str:
    x, y, w, h = node["x"], node["y"], node["w"], node["h"]
    kind = node["kind"]
    fill, stroke, textcol = STYLES[kind]
    out = [f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="14" fill="{fill}" stroke="{stroke}" stroke-width="1.6"/>']
    pad = 16
    if kind in ("accent", "warm", "green", "blue"):
        out.append(f'<rect x="{x + 8}" y="{y + 12}" width="4" height="{min(40, h - 24)}" rx="2" fill="{stroke}"/>')
    ty = y + 27
    has_bar = kind != "plain"
    if node["title"]:
        title_size = node["title_size"]
        max_chars = max(8, int((w - 2 * pad - (8 if has_bar else 0)) / (title_size * 0.56)))
        for row in textwrap.wrap(node["title"], width=max_chars, break_long_words=False):
            tx = x + w / 2 if node["center"] else x + pad + (8 if kind in ("accent", "warm", "green", "blue") else 0)
            anchor = ' text-anchor="middle"' if node["center"] else ""
            ff = SERIF if node["title_serif"] else FONT
            out.append(f'<text x="{tx}" y="{ty:.1f}"{anchor} font-family="{ff}" font-size="{title_size}" font-weight="700" fill="{textcol}">{escape(row)}</text>')
            ty += title_size * 1.22
        ty += 4
    for line in node["lines"]:
        body_size = node["body_size"]
        max_chars = max(10, int((w - 2 * pad - (8 if has_bar else 0)) / (body_size * 0.52)))
        stop = False
        for row in textwrap.wrap(str(line), width=max_chars, break_long_words=False):
            tx = x + w / 2 if node["center"] else x + pad + (8 if kind in ("accent", "warm", "green", "blue") else 0)
            anchor = ' text-anchor="middle"' if node["center"] else ""
            if ty > y + h - 8:
                stop = True
                break
            out.append(f'<text x="{tx}" y="{ty:.1f}"{anchor} font-size="{body_size}" fill="{textcol}">{escape(row)}</text>')
            ty += body_size * 1.32
        if stop:
            break
    return "\n".join(out)


def _edge(edge: dict) -> str:
    pts = edge["points"]
    d = "M " + " L ".join(f"{px} {py}" for px, py in pts)
    dash = ' stroke-dasharray="7 6"' if edge["dashed"] else ""
    out = [f'<path d="{d}" fill="none" stroke="{edge["color"]}" stroke-width="{edge["width"]}" stroke-linejoin="round" stroke-linecap="round" marker-end="url(#arrow)"{dash}/>']
    if edge["label"]:
        label = edge["label"]
        lx, ly = edge["label_pos"] or (sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts) - 7)
        out.append(
            f'<rect x="{lx - len(label) * 3.7:.1f}" y="{ly - 14}" width="{len(label) * 7.4:.1f}" height="19" rx="5" fill="{PAPER}" opacity="0.93"/>'
            f'<text x="{lx}" y="{ly}" text-anchor="middle" font-size="11.5" font-weight="700" fill="{edge["label_color"] or edge["color"]}">{escape(label)}</text>'
        )
    return "\n".join(out)


def _text_svg(t: dict) -> str:
    extra = ' font-style="italic"' if t["italic"] else ""
    return (
        f'<text x="{t["x"]}" y="{t["y"]}" font-family="{t["family"]}" font-size="{t["size"]}" font-weight="{t["weight"]}" fill="{t["color"]}" text-anchor="{t["anchor"]}"{extra}>{escape(t["value"])}</text>'
    )


def render_svg(model: dict) -> str:
    """Rigenera l'SVG dalle modifiche salvate nel modello."""
    m = normalize_model(model)
    parts = [_head(m)]
    for kind, idx in m["ops"]:
        if kind == "node":
            parts.append(_box(m["nodes"][idx]))
        elif kind == "edge":
            parts.append(_edge(m["edges"][idx]))
        elif kind == "text":
            parts.append(_text_svg(m["texts"][idx]))
    if m["footer_text"]:
        parts.append(f'<text x="44" y="{m["h"] - 20}" font-size="11.5" fill="#9a8e79">{escape(m["footer_text"])}</text>')
    parts.append("</svg>\n")
    return "\n".join(parts)
