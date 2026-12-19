"""Test v1.10: piano di ripasso — data esame, attività dilazionate, progresso."""
from __future__ import annotations

import os
import shutil
import sys
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
DATA = ROOT / "data-test" / "study-api"
if DATA.exists():
    shutil.rmtree(DATA)
os.environ["SBOBBINATRICE_DATA"] = str(DATA)
os.environ["SBOBBINATRICE_MODELS"] = str(ROOT / "models")

from fastapi.testclient import TestClient  # noqa: E402

from app import study  # noqa: E402
from app.server import create_app  # noqa: E402


def seed(store):
    for i in range(3):
        sid = f"dddddddd-dddd-4ddd-8ddd-ddddddddddd{i}"
        store.save({
            "id": sid, "title": f"Sbobina {i + 1}", "created_at": f"2026-12-1{i}T10:00:00+01:00",
            "duration": 1200 + i * 600, "language": "it", "model": "base", "word_count": 100,
            "subject": "Anatomia" if i == 0 else "",
            "segments": [{"start": 0, "end": 2, "text": "Testo di prova.", "words": []}],
            "unclear_points": [{"id": "u-1", "seg": 0, "resolved": False}] if i == 0 else [],
        })


def main() -> int:
    app = create_app()
    c = TestClient(app)
    store = app.state.store
    seed(store)
    today = date.today()
    d20 = (today + timedelta(days=20)).isoformat()
    d5 = (today + timedelta(days=5)).isoformat()
    d1 = (today + timedelta(days=1)).isoformat()

    print("1. Senza data: nessun piano")
    r = c.get("/api/study/plan")
    assert r.status_code == 200
    p = r.json()["plan"]
    assert p["exam_date"] is None and p["tasks"] == [] and p["progress"]["total"] == 0

    print("2. Data fra 20 giorni → 3 giri × 3 sbobine = 9 attività")
    r = c.put("/api/study/exam-date", json={"exam_date": d20})
    assert r.status_code == 200, r.text
    p = r.json()["plan"]
    tasks = p["tasks"]
    print("   tasks:", len(tasks), "| kinds:", {k: sum(1 for t in tasks if t["kind"] == k) for k in ("r1", "r2", "r3")})
    assert p["exam_date"] == d20 and p["days_left"] == 20
    assert len(tasks) == 9
    assert {t["kind"] for t in tasks} == {"r1", "r2", "r3"}
    assert all(t["due_date"] >= today.isoformat() and t["due_date"] <= d20 for t in tasks)
    assert tasks[0]["due_date"] <= tasks[-1]["due_date"]
    assert [t["session_title"] for t in tasks if t["kind"] == "r1"] == ["Sbobina 1", "Sbobina 2", "Sbobina 3"]
    assert any(t["unclear_count"] == 1 for t in tasks)
    assert all(t["estimated_minutes"] >= 5 for t in tasks)
    # righe tutto il giorno
    assert all(t["detail"] for t in tasks)

    print("3. Segna fatta → progresso, persistenza, riapri")
    tid = tasks[0]["id"]
    r = c.post("/api/study/done", json={"task_id": tid, "done": True})
    assert r.status_code == 200
    p2 = r.json()["plan"]
    assert p2["progress"] == {"done": 1, "total": 9}
    t0 = next(t for t in p2["tasks"] if t["id"] == tid)
    assert t0["done"] is True and t0["done_at"]
    assert c.get("/api/study/plan").json()["plan"]["progress"]["done"] == 1
    r = c.post("/api/study/done", json={"task_id": tid, "done": False})
    assert r.status_code == 200 and r.json()["plan"]["progress"]["done"] == 0

    print("4. Data fra 5 giorni → 2 giri × 3 = 6; fra 1 giorno → 1 giro × 3 = 3")
    r = c.put("/api/study/exam-date", json={"exam_date": d5})
    p5 = r.json()["plan"]
    assert len(p5["tasks"]) == 6 and {t["kind"] for t in p5["tasks"]} == {"r1", "r2"}
    r = c.put("/api/study/exam-date", json={"exam_date": d1})
    p1 = r.json()["plan"]
    assert len(p1["tasks"]) == 3 and {t["kind"] for t in p1["tasks"]} == {"r1"}
    assert all(t["due_date"] == d1 for t in p1["tasks"])

    print("5. Data già passata / non valida / assente; elimina data")
    for bad in ((today - timedelta(days=1)).isoformat(), "not-a-date", "2026-13-40"):
        assert c.put("/api/study/exam-date", json={"exam_date": bad}).status_code == 400, bad
    assert c.put("/api/study/exam-date", json={}).status_code == 200  # equivale a cancellare
    assert c.get("/api/study/plan").json()["plan"]["exam_date"] is None
    # nuova data valida e poi rimozione esplicita
    assert c.put("/api/study/exam-date", json={"exam_date": d5}).status_code == 200
    r = c.put("/api/study/exam-date", json={"exam_date": None})
    assert r.status_code == 200 and r.json()["plan"]["exam_date"] is None and r.json()["plan"]["tasks"] == []
    assert c.post("/api/study/done", json={"task_id": "", "done": True}).status_code == 400
    assert c.post("/api/study/done", json={"task_id": "x", "done": "si"}).status_code == 400

    print("6. build_plan deterministico con date fisse")
    s = [{"id": "a", "title": "A", "created_at": "2026-01-01T00:00:00", "duration": 600},
         {"id": "b", "title": "B", "created_at": "2026-01-02T00:00:00", "duration": 600}]
    base = date(2026, 1, 1)
    p = study.build_plan(s, "2026-01-21", {}, today=base)
    assert p["days_left"] == 20 and len(p["tasks"]) == 6
    assert study.build_plan(s, "2026-01-06", {}, today=base)["days_left"] == 5
    assert len(study.build_plan(s, "2026-01-06", {}, today=base)["tasks"]) == 4
    assert study.build_plan(s, "2025-12-31", {}, today=base)["expired"] is True
    print("STUDY API: OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
