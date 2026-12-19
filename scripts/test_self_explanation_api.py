"""Test v1.12: auto-spiegazione — salva in sessione, aggiorna, cancella."""
from __future__ import annotations

import os
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
DATA = ROOT / "data-test" / "self-explanation-api"
if DATA.exists():
    shutil.rmtree(DATA)
os.environ["SBOBBINATRICE_DATA"] = str(DATA)
os.environ["SBOBBINATRICE_MODELS"] = str(ROOT / "models")

from fastapi.testclient import TestClient  # noqa: E402

from app.server import create_app  # noqa: E402

SID = "11111111-aaaa-4bbb-8ccc-111111111111"


def seed(store):
    store.save({
        "id": SID, "title": "Auto-spiegazione", "created_at": "2026-12-19T10:00:00+01:00",
        "duration": 6, "language": "it", "model": "base", "word_count": 10,
        "segments": [{"start": 0, "end": 6, "text": "La fotosintesi trasforma la luce in energia chimica.", "words": []}],
    })


def main() -> int:
    app = create_app()
    c = TestClient(app)
    seed(app.state.store)

    print("1. All’inizio nessuna auto-spiegazione")
    assert c.get(f"/api/sessions/{SID}/self-explanation").json()["self_explanation"] is None
    assert c.get(f"/api/sessions/{SID}").json().get("self_explanation") is None

    print("2. Salva tre parole; crea created_at/updated_at e conteggio parole")
    r = c.put(f"/api/sessions/{SID}/self-explanation", json={"text": "  La fotosintesi usa la luce  "})
    assert r.status_code == 200, r.text[:300]
    ex = r.json()["self_explanation"]
    print("   ", ex)
    assert ex["text"] == "La fotosintesi usa la luce" and ex["word_count"] == 5 and ex["created_at"] and ex["updated_at"]
    s = c.get(f"/api/sessions/{SID}").json()
    assert s["self_explanation"]["text"] == ex["text"]
    assert c.get(f"/api/sessions/{SID}/self-explanation").json()["self_explanation"]["word_count"] == 5

    print("3. Aggiorna: conserva created_at, cambia updated_at, nuovo conteggio")
    r2 = c.put(f"/api/sessions/{SID}/self-explanation", json={"text": "Fotosintesi: luce in energia"})
    assert r2.status_code == 200
    ex2 = r2.json()["self_explanation"]
    assert ex2["text"] == "Fotosintesi: luce in energia" and ex2["word_count"] == 4
    assert ex2["created_at"] == ex["created_at"]

    print("4. Validazioni")
    for payload in ({"text": ""}, {"text": "   "}, {"text": "x" * 2001}, {"text": 123}, {}):
        r = c.put(f"/api/sessions/{SID}/self-explanation", json=payload)
        assert r.status_code == 400, (payload, r.status_code)
    assert c.put("/api/sessions/nope/self-explanation", json={"text": "ciao"}).status_code == 404
    assert c.get("/api/sessions/nope/self-explanation").status_code == 404

    print("5. Cancella")
    r = c.delete(f"/api/sessions/{SID}/self-explanation")
    assert r.status_code == 200 and r.json()["self_explanation"] is None
    assert c.get(f"/api/sessions/{SID}/self-explanation").json()["self_explanation"] is None
    assert c.delete(f"/api/sessions/nope/self-explanation").status_code == 404
    print("SELF EXPLANATION API: OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
