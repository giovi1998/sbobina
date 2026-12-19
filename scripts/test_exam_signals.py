"""Test v1.9: segnali d'esame estesi (questo lo chiedo, ripeto, per l'esame...)."""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from app import insights  # noqa: E402


def main() -> int:
    session = {"segments": [
        {"start": 0, "end": 4, "text": "Questo lo chiedo: qual è la funzione della placenta?"},
        {"start": 4, "end": 8, "text": "Ve lo ripeto, mi raccomando: la fase luminosa produce ATP e NADPH."},
        {"start": 8, "end": 12, "text": "Per l'esame non dimenticate la differenza tra le due fasi."},
        {"start": 12, "end": 16, "text": "La lezione di oggi è conclusa, vi saluto."},
    ]}
    kps = insights.key_points(session, limit=10)
    print([(k["index"], k["score"], k["reasons"]) for k in kps])
    reasons = {r for k in kps for r in k.get("reasons", [])}
    for want in ("questo lo chiedo", "ve lo ripeto", "ripeto", "mi raccomando", "per l'esame", "non dimenticate"):
        assert want in reasons, f"manca il segnale {want}"
    assert all(k["index"] != 3 for k in kps), "la frase neutra non deve diventare un segnale"
    print("EXAM SIGNALS: OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
