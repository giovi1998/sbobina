"""Test v1.10.1: esercizi generati localmente dal contenuto della lezione."""
from __future__ import annotations

import os
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
DATA = ROOT / "data-test" / "exercises-api"
if DATA.exists():
    shutil.rmtree(DATA)
os.environ["SBOBBINATRICE_DATA"] = str(DATA)
os.environ["SBOBBINATRICE_MODELS"] = str(ROOT / "models")

from fastapi.testclient import TestClient  # noqa: E402

from app import exercises  # noqa: E402
from app.server import create_app  # noqa: E402

SID = "ffffffff-ffff-4fff-8fff-ffffffffffff"


def seed(store):
    store.save({
        "id": SID, "title": "Esercizi di prova", "created_at": "2026-12-19T10:00:00+01:00",
        "duration": 24, "language": "it", "model": "base", "word_count": 50,
        "segments": [
            {"start": 0, "end": 5, "text": "La fotosintesi clorofilliana trasforma la luce solare in energia chimica.", "words": []},
            {"start": 5, "end": 10, "text": "La fase luminosa produce 30 molecole di ATP in 20 secondi.", "words": []},
            {"start": 10, "end": 15, "text": "Il ciclo di Calvin avviene nel cloroplasto e produce zuccheri semplici.", "words": []},
            {"start": 15, "end": 20, "text": "La clorofilla assorbe la luce rossa e blu durante la fotosintesi.", "words": []},
            {"start": 20, "end": 24, "text": "La fotosintesi è importante per la vita sulla Terra.", "words": []},
        ],
    })


def main() -> int:
    app = create_app()
    c = TestClient(app)
    seed(app.state.store)

    print("1. Genera esercizi")
    r = c.get(f"/api/sessions/{SID}/exercises")
    assert r.status_code == 200, r.text[:300]
    items = r.json()["exercises"]
    print("   kinds:", [x["kind"] for x in items])
    assert 3 <= len(items) <= 6
    assert all(x["prompt"] and x["id"] and x["quote"] for x in items)
    cloze = [x for x in items if x["kind"] == "cloze"]
    assert len(cloze) >= 2, cloze
    for x in cloze:
        assert "_____" in x["prompt"]
        assert isinstance(x["options"], list) and len(x["options"]) >= 3
        assert 0 <= x["correct_index"] < len(x["options"])
        assert x["options"][x["correct_index"]] == x["correct"]
        assert len(x["options"]) == len(set(x["options"]))
        assert all(x["correct"] != o or i == x["correct_index"] for i, o in enumerate(x["options"]))
        assert x["explanation"].startswith("Testo della lezione:")
    assert all(x["start"] >= 0 and x["timestamp"] for x in items)

    print("2. Determinismo e limite")
    a = exercises.generate_exercises(app.state.store.get(SID), limit=6)
    b = exercises.generate_exercises(app.state.store.get(SID), limit=6)
    assert a == b
    assert len(c.get(f"/api/sessions/{SID}/exercises?limit=2").json()["exercises"]) == 2
    assert c.get(f"/api/sessions/{SID}/exercises?limit=99").status_code == 422
    assert c.get("/api/sessions/nope/exercises").status_code == 404
    assert exercises.generate_exercises({"id": "x", "segments": []}) == []

    print("3. La risposta corretta è davvero nel testo originario")
    for x in cloze:
        assert x["correct"] in x["quote"]

    print("4. Una frase lunghissima viene accorciata attorno alla lacuna")
    long_text = ("La fotosintesi clorofilliana trasforma la luce solare in energia chimica e coinvolge "
                 + " ".join(["cloroplasto clorofilla mitocondrio citoplasma membrana ossigeno glucosio anidride carbonica"] * 8)
                 + " e produce 30 molecole di ATP in 20 secondi.")
    assert len(long_text.split()) > 80
    long_session = {"id": "long", "segments": [{"start": 5, "end": 10, "text": long_text, "words": []}]}
    long_items = exercises.generate_exercises(long_session, limit=1)
    assert long_items and long_items[0]["kind"] == "cloze", long_items
    lp = long_items[0]["prompt"]
    print("   prompt:", lp[:160], "...", len(lp.split()), "parole")
    assert len(lp.split()) <= 31, len(lp.split())
    assert "_____" in lp and ("…" in lp)
    assert long_items[0]["correct"] in long_items[0]["quote"]
    assert len(long_items[0]["explanation"]) < 600
    print("EXERCISES API: OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
