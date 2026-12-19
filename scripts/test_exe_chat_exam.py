"""Test v1.17 del pacchetto: Chat con fonti ed Esame simulato dentro Sbobina.exe."""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import time
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parent.parent
EXE = Path(os.environ.get("SBOBBINA_EXE") or (ROOT / "dist" / "Sbobina" / "Sbobina.exe"))
DATA = ROOT / "data-test" / "exe-chat-exam"
PORT = 8785
BASE = f"http://127.0.0.1:{PORT}"
S1 = "aaaa7777-aaaa-4aaa-8aaa-aaaaaaaaaaa7"
S2 = "bbbb8888-bbbb-4bbb-8bbb-bbbbbbbbbbb8"


def seed():
    sessions = [
        (S1, "La fotosintesi", "2026-12-19T10:00:00+01:00", [
            ["La fotosintesi avviene sempre nei cloroplasti delle piante.", 0],
            ["La clorofilla assorbe la luce rossa e blu.", 3],
            ["La fase luminosa produce 30 molecole di ATP in 20 secondi.", 6],
            ["La fotosintesi trasforma la luce solare in energia chimica.", 9],
        ], [
            {"text": "Che cos’è la fotosintesi?", "seg": 0, "kind_label": "Definizione"},
            {"text": "Che ruolo ha la clorofilla?", "seg": 1, "kind_label": "Ruolo"},
        ]),
        (S2, "La memoria", "2026-12-19T11:00:00+01:00", [
            ["La memoria a breve termine conserva poche informazioni per pochi secondi.", 0],
            ["La memoria a lungo termine può durare molti anni.", 3],
            ["Per esempio, ripetere ad alta voce aiuta a ricordare.", 6],
            ["Il sonno è importante per consolidare la memoria.", 9],
        ], [{"text": "Che differenza c’è tra memoria a breve e a lungo termine?", "seg": 0, "kind_label": "Confronto"}]),
    ]
    for sid, title, created, segs, qs in sessions:
        d = DATA / "sessions" / sid
        d.mkdir(parents=True)
        (d / "session.json").write_text(json.dumps({
            "id": sid, "title": title, "tags": ["test"], "created_at": created, "duration": 12,
            "language": "it", "model": "base", "word_count": 50,
            "segments": [{"start": s, "end": s + 3, "text": t, "words": []} for t, s in segs],
            "study_questions": qs,
        }, ensure_ascii=False), encoding="utf-8")


def main() -> int:
    if DATA.exists():
        shutil.rmtree(DATA)
    DATA.mkdir(parents=True)
    seed()
    env = os.environ.copy()
    env["SBOBBINATRICE_DATA"] = str(DATA)
    for k in ("SBOBBINATRICE_MODELS", "SBOBBINATRICE_TEST_STREAM_WAV", "SBOBBINATRICE_TEST_STREAM_SPEED"):
        env.pop(k, None)
    p = subprocess.Popen([str(EXE), "--no-window", "--port", str(PORT)], cwd=str(ROOT), env=env,
                         stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print("exe pid", p.pid)
    try:
        c = httpx.Client(base_url=BASE, timeout=120)
        for _ in range(100):
            try:
                if c.get("/api/health").status_code == 200:
                    break
            except Exception:
                pass
            time.sleep(0.4)
        h = c.get("/api/health").json()
        print("health:", h)
        assert h["version"] == "1.20.0"
        r = c.post("/api/chat", json={"question": "fotosintesi cloroplasti"})
        assert r.status_code == 200, r.text[:300]
        res = r.json()["results"]
        print("chat:", [(x["session_title"], x["timestamp"]) for x in res])
        assert res and res[0]["session_title"] == "La fotosintesi" and res[0]["timestamp"] == "00:00"
        assert c.post("/api/chat", json={"question": "   "}).status_code == 400
        r = c.post("/api/exam/generate", json={"session_id": S1, "count": 5})
        assert r.status_code == 200, r.text[:300]
        ex = r.json()["exam"]
        print("exam types:", [q["type"] for q in ex["questions"]])
        assert ex["actual"] == 5 and ex["counts"]["multiple"] >= 1 and ex["counts"]["open"] >= 1
        assert any(q["session_id"] == S1 for q in ex["questions"])
        assert c.post("/api/exam/generate", json={"session_id": S1, "count": 0}).status_code == 400
        print("PACKAGED EXE CHAT + EXAM: OK")
        return 0
    finally:
        if p.poll() is None:
            p.terminate()
        try:
            p.wait(timeout=8)
        except Exception:
            p.kill()


if __name__ == "__main__":
    raise SystemExit(main())
