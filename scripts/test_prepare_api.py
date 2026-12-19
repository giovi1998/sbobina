"""Test v1.20: preparazione locale di una sbobina con un solo comando."""
from __future__ import annotations

import os
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
DATA = ROOT / "data-test" / "prepare-api"
if DATA.exists():
    shutil.rmtree(DATA)
os.environ["SBOBBINATRICE_DATA"] = str(DATA)
os.environ["SBOBBINATRICE_MODELS"] = str(ROOT / "models")

from fastapi.testclient import TestClient  # noqa: E402

from app.server import create_app  # noqa: E402

SID = "eeee1111-eeee-4eee-8eee-eeeeeeeeeee1"
SID2 = "eeee2222-eeee-4eee-8eee-eeeeeeeeeee2"


def seed_text(title):
    phrases = [
        "La fotosintesi clorofilliana avviene nei cloroplasti delle piante.",
        "La clorofilla assorbe la luce rossa e blu e produce energia chimica.",
        "La fotosintesi trasforma la luce solare in zuccheri e ossigeno.",
        "La fase luminosa produce ATP e la fase oscura fissa l'anidride carbonica.",
        "La fotosintesi e la clorofilla sono importanti per la vita delle piante.",
        "Ricorda che la fotosintesi produce glucosio e ossigeno: è un concetto importante per l'esame.",
    ]
    return [{"start": i * 5.0, "end": i * 5.0 + 4.0, "text": t, "words": []}
            for i, t in enumerate(phrases * 4)]


def main() -> int:
    app = create_app()
    c = TestClient(app)
    store = app.state.store
    store.save({"id": SID, "title": "La fotosintesi", "created_at": "2026-12-19T19:00:00+01:00",
                "duration": 120, "language": "it", "model": "base", "status": "done",
                "segments": seed_text("La fotosintesi"), "tags": []})
    store.save({"id": SID2, "title": "Lezione già organizzata", "created_at": "2026-12-19T19:05:00+01:00",
                "duration": 1, "language": "it", "model": "base", "status": "done",
                "segments": [{"start": 0, "end": 1, "text": "Contenuto già pronto.", "words": []}],
                "tags": ["tag dell’utente"]})

    print("1. Prepara tutto: tag suggeriti e conteggi")
    r = c.post(f"/api/sessions/{SID}/prepare")
    assert r.status_code == 200, r.text[:400]
    res = r.json()
    print("   ", {k: res[k] for k in ("tags_added", "tags", "comparison", "counts")})
    assert res["tags_added"] and any("fotosintesi" in t or "clorofilla" in t or "cloroplasti" in t for t in res["tags"]), res["tags"]
    assert res["comparison"] == "no_pdf"
    assert all(isinstance(res["counts"][k], int) for k in ("keypoints", "suggestions", "exercises"))
    assert res["counts"]["exercises"] >= 1
    after = c.get(f"/api/sessions/{SID}").json()
    assert after["tags"] == res["tags"]

    print("2. Seconda chiamata: nessun tag duplicato, non sovrascrive i tag esistenti")
    res2 = c.post(f"/api/sessions/{SID}/prepare").json()
    assert res2["tags_added"] == [] and res2["tags"] == res["tags"]
    r2 = c.post(f"/api/sessions/{SID2}/prepare").json()
    assert r2["tags_added"] == [] and r2["tags"] == ["tag dell’utente"]
    assert c.get(f"/api/sessions/{SID2}").json()["tags"] == ["tag dell’utente"]

    print("3. Con PDF: genera il confronto automatico una volta")
    with open(ROOT / "testdata" / "slide_di_prova.pdf", "rb") as fh:
        rf = c.post(f"/api/sessions/{SID2}/pdf", files={"file": ("dispensa.pdf", fh, "application/pdf")})
    assert rf.status_code == 200, rf.text[:400]
    r3 = c.post(f"/api/sessions/{SID2}/prepare").json()
    print("   comparison:", r3["comparison"], r3["comparison_error"])
    assert r3["comparison"] in ("generated", "error"), r3
    if r3["comparison"] == "generated":
        assert c.get(f"/api/sessions/{SID2}/comparison").json().get("comparison")
        r4 = c.post(f"/api/sessions/{SID2}/prepare").json()
        assert r4["comparison"] == "existing"
    print("PREPARE API: OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
