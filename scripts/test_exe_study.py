"""Test v1.10 del pacchetto: Piano di ripasso dentro Sbobina.exe."""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import time
from datetime import date, timedelta
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parent.parent
EXE = Path(os.environ.get("SBOBBINA_EXE") or (ROOT / "dist" / "Sbobina" / "Sbobina.exe"))
DATA = ROOT / "data-test" / "exe-study"
PORT = 8781
BASE = f"http://127.0.0.1:{PORT}"


def main() -> int:
    if DATA.exists():
        shutil.rmtree(DATA)
    for i in range(2):
        sdir = DATA / "sessions" / f"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee{i}"
        sdir.mkdir(parents=True)
        (sdir / "session.json").write_text(json.dumps({
            "id": sdir.name, "title": f"Studio {i + 1}", "created_at": f"2026-12-1{i}T10:00:00+01:00",
            "duration": 1200, "language": "it", "model": "base", "word_count": 5,
            "segments": [{"start": 0, "end": 2, "text": "Testo di prova.", "words": []}],
        }, ensure_ascii=False), encoding="utf-8")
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
        index = c.get("/").text
        assert "Piano di ripasso" in index
        plan = c.get("/api/study/plan").json()["plan"]
        assert plan["exam_date"] is None and plan["tasks"] == []
        d20 = (date.today() + timedelta(days=20)).isoformat()
        r = c.put("/api/study/exam-date", json={"exam_date": d20})
        assert r.status_code == 200, r.text[:300]
        p20 = r.json()["plan"]
        print("tasks:", len(p20["tasks"]))
        assert p20["days_left"] == 20 and len(p20["tasks"]) == 6
        tid = p20["tasks"][0]["id"]
        r = c.post("/api/study/done", json={"task_id": tid, "done": True})
        assert r.status_code == 200 and r.json()["plan"]["progress"] == {"done": 1, "total": 6}
        assert c.get("/api/study/plan").json()["plan"]["progress"]["done"] == 1
        print("PACKAGED EXE STUDY: OK")
        return 0
    finally:
        if p.poll() is None:
            p.terminate()
        try:
            p.wait(timeout=8)
        except Exception:
            p.kill()
        log = DATA / "logs" / "sbobina.log"
        if log.exists():
            print("--- log tail ---")
            print(log.read_text(encoding="utf-8", errors="replace")[-400:])


if __name__ == "__main__":
    raise SystemExit(main())
