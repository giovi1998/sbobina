"""Test v1.12 del pacchetto: auto-spiegazione dentro Sbobina.exe."""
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
DATA = ROOT / "data-test" / "exe-self-explanation"
PORT = 8783
BASE = f"http://127.0.0.1:{PORT}"
SID = "11111111-2222-4333-8444-555555555555"


def main() -> int:
    if DATA.exists():
        shutil.rmtree(DATA)
    sdir = DATA / "sessions" / SID
    sdir.mkdir(parents=True)
    (sdir / "session.json").write_text(json.dumps({
        "id": SID, "title": "Auto-spiegazione nel pacchetto", "created_at": "2026-12-19T10:00:00+01:00",
        "duration": 6, "language": "it", "model": "base", "word_count": 10,
        "segments": [{"start": 0, "end": 6, "text": "La fotosintesi trasforma la luce in energia chimica.", "words": []}],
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
        assert h["version"] == "1.21.0"
        assert c.get(f"/api/sessions/{SID}/self-explanation").json()["self_explanation"] is None
        r = c.put(f"/api/sessions/{SID}/self-explanation", json={"text": "La fotosintesi usa la luce"})
        assert r.status_code == 200, r.text[:300]
        ex = r.json()["self_explanation"]
        print("self_explanation:", ex)
        assert ex["word_count"] == 5 and ex["text"] == "La fotosintesi usa la luce"
        assert c.get(f"/api/sessions/{SID}").json()["self_explanation"]["text"] == ex["text"]
        assert c.delete(f"/api/sessions/{SID}/self-explanation").status_code == 200
        assert c.get(f"/api/sessions/{SID}/self-explanation").json()["self_explanation"] is None
        print("PACKAGED EXE SELF EXPLANATION: OK")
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
