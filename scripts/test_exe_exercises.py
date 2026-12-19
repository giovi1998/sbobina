"""Test v1.11 del pacchetto: esercizi generati dentro Sbobina.exe."""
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
DATA = ROOT / "data-test" / "exe-exercises"
PORT = 8782
BASE = f"http://127.0.0.1:{PORT}"
SID = "12345678-1234-4234-8234-123456789012"


def main() -> int:
    if DATA.exists():
        shutil.rmtree(DATA)
    sdir = DATA / "sessions" / SID
    sdir.mkdir(parents=True)
    (sdir / "session.json").write_text(json.dumps({
        "id": SID, "title": "Esercizi nel pacchetto", "created_at": "2026-12-19T10:00:00+01:00",
        "duration": 10, "language": "it", "model": "base", "word_count": 30,
        "segments": [
            {"start": 0, "end": 5, "text": "La fotosintesi clorofilliana trasforma la luce solare in energia chimica.", "words": []},
            {"start": 5, "end": 10, "text": "La fase luminosa produce 30 molecole di ATP in 20 secondi.", "words": []},
        ],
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
        r = c.get(f"/api/sessions/{SID}/exercises")
        assert r.status_code == 200, r.text[:300]
        items = r.json()["exercises"]
        print("exercises:", [(x["kind"], x["correct"]) for x in items])
        assert len(items) >= 1
        assert all(x["prompt"] and x["quote"] for x in items)
        assert any(x["kind"] == "cloze" and 0 <= x["correct_index"] < len(x["options"]) for x in items)
        assert len(c.get(f"/api/sessions/{SID}/exercises?limit=1").json()["exercises"]) == 1
        print("PACKAGED EXE EXERCISES: OK")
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
