"""Test v1.9: tasto «?» — punti poco chiari, note, risolto, domande da fare."""
from __future__ import annotations

import os
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
DATA = ROOT / "data-test" / "unclear-api"
if DATA.exists():
    shutil.rmtree(DATA)
os.environ["SBOBBINATRICE_DATA"] = str(DATA)
os.environ["SBOBBINATRICE_MODELS"] = str(ROOT / "models")

from fastapi.testclient import TestClient  # noqa: E402

from app.server import create_app  # noqa: E402

SID = "88888888-8888-4888-8888-888888888888"


def seed(store):
    store.save({
        "id": SID, "title": "Prova tasto ?", "created_at": "2026-12-19T10:00:00+01:00",
        "duration": 9, "language": "it", "model": "base", "word_count": 12,
        "segments": [
            {"start": 0, "end": 3, "text": "Il primo concetto è chiaro.", "words": []},
            {"start": 3, "end": 6, "text": "Il secondo concetto non mi è chiaro per niente.", "words": []},
            {"start": 6, "end": 9, "text": "Il terzo concetto è un esempio.", "words": []},
        ],
    })


def main() -> int:
    app = create_app()
    c = TestClient(app)
    store = app.state.store
    seed(store)

    print("1. Aggiungi un punto «?» sul segmento 1")
    r = c.post(f"/api/sessions/{SID}/unclear", json={"segment": 1})
    assert r.status_code == 200, r.text
    p = r.json()["point"]
    print("   ", p)
    assert p["id"].startswith("u-") and p["seg"] == 1 and p["resolved"] is False
    assert p["start"] == 3.0 and p["end"] == 6.0 and "secondo concetto" in p["text"]
    uid = p["id"]
    assert len(r.json()["unclear_points"]) == 1
    assert c.get(f"/api/sessions/{SID}").json()["unclear_points"][0]["id"] == uid
    assert c.get("/api/sessions").json()["sessions"][0]["unclear_count"] == 1

    print("2. Doppio clic sullo stesso segmento: stessa voce, nota aggiornata")
    r = c.post(f"/api/sessions/{SID}/unclear", json={"segment": 1, "note": "Perché succede?"})
    assert r.status_code == 200 and len(r.json()["unclear_points"]) == 1
    assert r.json()["point"]["id"] == uid and r.json()["point"]["note"] == "Perché succede?"

    print("3. PATCH: nota e risolto; validazioni")
    r = c.patch(f"/api/sessions/{SID}/unclear/{uid}", json={"note": "  Cosa significa?  "})
    assert r.status_code == 200 and r.json()["point"]["note"] == "Cosa significa?"
    r = c.patch(f"/api/sessions/{SID}/unclear/{uid}", json={"resolved": True})
    assert r.status_code == 200 and r.json()["point"]["resolved"] is True
    assert c.get("/api/sessions").json()["sessions"][0]["unclear_count"] == 0
    assert c.patch(f"/api/sessions/{SID}/unclear/{uid}", json={"resolved": "si"}).status_code == 400
    assert c.patch(f"/api/sessions/{SID}/unclear/{uid}", json={"boh": 1}).status_code == 400
    assert c.patch(f"/api/sessions/{SID}/unclear/u-0000000000", json={"resolved": True}).status_code == 404

    print("4. Dopo resolved si può segnare di nuovo lo stesso segmento")
    r = c.post(f"/api/sessions/{SID}/unclear", json={"segment": 1})
    assert r.status_code == 200 and len(r.json()["unclear_points"]) == 2
    uid2 = r.json()["point"]["id"]
    assert uid2 != uid

    print("5. Aggiungi un altro punto; riapri il primo; elimina")
    r = c.post(f"/api/sessions/{SID}/unclear", json={"segment": 2})
    uid3 = r.json()["point"]["id"]
    assert len(r.json()["unclear_points"]) == 3
    r = c.patch(f"/api/sessions/{SID}/unclear/{uid}", json={"resolved": False})
    assert r.status_code == 200 and r.json()["point"]["resolved"] is False
    assert c.get("/api/sessions").json()["sessions"][0]["unclear_count"] == 3
    r = c.delete(f"/api/sessions/{SID}/unclear/{uid2}")
    assert r.status_code == 200 and len(r.json()["unclear_points"]) == 2
    assert c.delete(f"/api/sessions/{SID}/unclear/{uid2}").status_code == 404

    print("6. Validazioni e persistenza")
    assert c.post(f"/api/sessions/{SID}/unclear", json={"segment": 99}).status_code == 400
    assert c.post(f"/api/sessions/{SID}/unclear", json={"segment": "x"}).status_code == 400
    assert c.post(f"/api/sessions/{SID}/unclear", json={"segment": 0, "note": "x" * 2001}).status_code == 400
    assert c.post("/api/sessions/nope/unclear", json={"segment": 0}).status_code == 404
    assert c.patch(f"/api/sessions/{SID}/unclear/{uid}", json={"note": None}).status_code == 200
    s = c.get(f"/api/sessions/{SID}").json()
    assert len(s["unclear_points"]) == 2
    print("UNCLEAR API: OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
