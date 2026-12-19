"""Rigenera uno SVG dallo schema JSON con lo stesso renderer usato dall'app.

Uso:  .venv\\Scripts\\python.exe scripts\\render_schema.py modello.json uscita.svg
Senza file di uscita stampa l'SVG su stdout. Il rendering è deterministico:
stesso modello + stesso codice = stesse istruzioni SVG.
"""
from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from app import schemas  # noqa: E402


def main() -> int:
    if len(sys.argv) < 2:
        print("Uso: render_schema.py <modello.json> [uscita.svg]", file=sys.stderr)
        return 2
    src = Path(sys.argv[1])
    model = json.loads(src.read_text(encoding="utf-8"))
    if isinstance(model, dict) and "schema" in model and "nodes" not in model:
        model = model["schema"]
    normalized = schemas.normalize_model(model)
    svg = schemas.render_svg(normalized)
    if len(sys.argv) > 2:
        out = Path(sys.argv[2])
        out.write_text(svg, encoding="utf-8")
        print(f"scritto {out} ({len(svg)} byte) · SHA-256 {hashlib.sha256(svg.encode()).hexdigest()}")
        print(f"sorgente {src} · SHA-256 {hashlib.sha256(src.read_bytes()).hexdigest()}")
    else:
        sys.stdout.write(svg)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
