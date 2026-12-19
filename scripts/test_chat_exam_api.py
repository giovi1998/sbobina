"""Test v1.17: Chat locale con fonti ed Esame simulato misto."""
from __future__ import annotations

import os
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
DATA = ROOT / "data-test" / "chat-exam-api"
if DATA.exists():
    shutil.rmtree(DATA)
os.environ["SBOBBINATRICE_DATA"] = str(DATA)
os.environ["SBOBBINATRICE_MODELS"] = str(ROOT / "models")

from fastapi.testclient import TestClient  # noqa: E402

from app import chat, exam  # noqa: E402
from app.server import create_app  # noqa: E402

S1 = "aaaa1111-aaaa-4aaa-8aaa-aaaaaaaaaaa1"
S2 = "bbbb2222-bbbb-4bbb-8bbb-bbbbbbbbbbb2"


def main() -> int:
    app = create_app()
    c = TestClient(app)
    store = app.state.store
    store.save({
        "id": S1, "title": "La fotosintesi", "tags": ["biologia", "piante"], "created_at": "2026-12-19T10:00:00+01:00",
        "duration": 18, "language": "it", "model": "base", "word_count": 60,
        "segments": [
            {"start": 0, "end": 3, "text": "La fotosintesi avviene sempre nei cloroplasti delle piante.", "words": []},
            {"start": 3, "end": 6, "text": "La clorofilla assorbe la luce rossa e blu.", "words": []},
            {"start": 6, "end": 9, "text": "La fase luminosa produce 30 molecole di ATP in 20 secondi.", "words": []},
            {"start": 9, "end": 12, "text": "La fotosintesi trasforma la luce solare in energia chimica.", "words": []},
        ],
        "study_questions": [
            {"text": "Che cos’è la fotosintesi?", "seg": 0, "kind_label": "Definizione"},
            {"text": "Che ruolo ha la clorofilla?", "seg": 1, "kind_label": "Ruolo"},
        ],
    })
    store.save({
        "id": S2, "title": "La memoria", "tags": ["psicologia"], "created_at": "2026-12-19T11:00:00+01:00",
        "duration": 16, "language": "it", "model": "base", "word_count": 40,
        "segments": [
            {"start": 0, "end": 3, "text": "La memoria a breve termine conserva poche informazioni per pochi secondi.", "words": []},
            {"start": 3, "end": 6, "text": "La memoria a lungo termine può durare molti anni.", "words": []},
            {"start": 6, "end": 9, "text": "Per esempio, ripetere ad alta voce aiuta a ricordare.", "words": []},
            {"start": 9, "end": 12, "text": "Il sonno è importante per consolidare la memoria.", "words": []},
            {"start": 12, "end": 16, "text": "La memoria di lavoro è un sistema limitato.", "words": []},
        ],
    })

    print("1. Chat: cerca in tutte le sbobine e cita la fonte")
    r = c.post("/api/chat", json={"question": "fotosintesi cloroplasti"})
    assert r.status_code == 200, r.text[:300]
    body = r.json()
    print("   risultati:", [(x["session_title"], x["timestamp"]) for x in body["results"]])
    assert body["results"], body
    assert body["results"][0]["session_id"] == S1 and "cloroplasti" in body["results"][0]["text"].lower()
    assert body["results"][0]["timestamp"] == "00:00" and body["results"][0]["url"].startswith("#/session/")
    assert body["note"] and "modello generativo" in body["note"]

    print("2. Case-insensitive e filtro per una sola sbobina")
    r = c.post("/api/chat", json={"question": "MEMORIA a BREVE termine", "session_id": S2})
    b2 = r.json()
    assert r.status_code == 200 and all(x["session_id"] == S2 for x in b2["results"])
    assert any("breve termine" in x["text"].lower() for x in b2["results"])
    r = c.post("/api/chat", json={"question": "memoria", "session_id": S1})
    assert r.status_code == 200 and r.json()["results"] == [], "il filtro sessione non deve restituire l’altra lezione"

    print("3. Chat: domanda vuota, senza risultati, limite")
    assert c.post("/api/chat", json={"question": "   "}).status_code == 400
    r = c.post("/api/chat", json={"question": "astronomia quantistica"})
    assert r.status_code == 200 and r.json()["results"] == [] and r.json()["message"]
    r = c.post("/api/chat", json={"question": "memoria", "limit": 1})
    assert len(r.json()["results"]) == 1
    r = c.post("/api/chat", json={"question": "memoria", "session_id": "nope"})
    assert r.status_code == 404

    print("4. Esame: misto, con tipi alternati e riferimenti")
    ex = exam.build_exam([store.get(S1)], count=5)
    qs = ex["questions"]
    print("   tipi:", [q["type"] for q in qs], "| counts:", ex["counts"])
    assert ex["actual"] == 5 and ex["requested"] == 5
    assert ex["counts"]["multiple"] >= 1 and ex["counts"]["open"] >= 1
    assert [q["id"] for q in qs] == [f"exam-{i}" for i in range(1, 6)]
    assert len({q["prompt"] for q in qs}) == len(qs)
    for q in qs:
        assert q["session_id"] == S1 and q["session_title"] == "La fotosintesi"
        if q["type"] == "multiple":
            assert 0 <= q["correct_index"] < len(q["options"]) and q["explanation"]
        else:
            assert q["reference"] and q["prompt"]
    assert exam.build_exam([store.get(S1)], count=5) == ex, "generazione deterministica"

    print("5. Esame su più sbobine: rotazione e filtro")
    exall = exam.build_exam([store.get(S1), store.get(S2)], count=6)
    sids = {q["session_id"] for q in exall["questions"]}
    print("   sessioni:", sids, "| tipi:", [q["type"] for q in exall["questions"]])
    assert sids == {S1, S2}, "l’esame misto deve usare più sbobine"
    assert exall["counts"]["multiple"] >= 1 and exall["counts"]["open"] >= 1
    r = c.post("/api/exam/generate", json={"session_id": S2, "count": 4})
    assert r.status_code == 200, r.text[:300]
    e = r.json()["exam"]
    assert e["actual"] == 4 and all(q["session_id"] == S2 for q in e["questions"])
    r = c.post("/api/exam/generate", json={"count": 5})
    assert r.status_code == 200 and len(r.json()["exam"]["questions"]) == 5

    print("6. Esame: validazioni")
    for bad in (0, 21, -1, "tante", True):
        r = c.post("/api/exam/generate", json={"session_id": S1, "count": bad})
        assert r.status_code == 400, (bad, r.status_code, r.text[:200])
    assert c.post("/api/exam/generate", json={"session_id": "nope", "count": 5}).status_code == 404
    try:
        exam.build_exam([], count=5)
        raise AssertionError("doveva fallire senza sbobine")
    except exam.ExamError:
        pass
    print("CHAT + EXAM API: OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
