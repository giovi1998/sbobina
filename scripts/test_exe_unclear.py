"""Test v1.9 del pacchetto: tasto «?» / punti da chiarire dentro Sbobina.exe."""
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
DATA = ROOT / "data-test" / "exe-unclear"
PORT = 8779
BASE = f"http://127.0.0.1:{PORT}"
SID = "99999999-9999-4999-8999-999999999999"


def main() -> int:
    if DATA.exists():
        shutil.rmtree(DATA)
    sdir = DATA / "sessions" / SID
    sdir.mkdir(parents=True)
    (sdir / "session.json").write_text(json.dumps({
        "id": SID, "title": "Tasto ? nel pacchetto", "created_at": "2026-12-19T10:00:00+01:00",
        "duration": 6, "language": "it", "model": "base", "word_count": 10,
        "segments": [
            {"start": 0, "end": 3, "text": "Questo concetto è chiaro.", "words": []},
            {"start": 3, "end": 6, "text": "Questo concetto invece mi è poco chiaro.", "words": []},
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
        r = c.post(f"/api/sessions/{SID}/unclear", json={"segment": 1})
        assert r.status_code == 200, r.text[:300]
        point = r.json()["point"]
        print("point:", point)
        uid = point["id"]
        r = c.patch(f"/api/sessions/{SID}/unclear/{uid}", json={"note": "Cosa significa?"})
        assert r.status_code == 200 and r.json()["point"]["note"] == "Cosa significa?"
        s = c.get(f"/api/sessions/{SID}").json()
        assert len(s["unclear_points"]) == 1 and s["unclear_points"][0]["note"] == "Cosa significa?"
        assert c.get("/api/sessions").json()["sessions"][0]["unclear_count"] == 1
        assert c.delete(f"/api/sessions/{SID}/unclear/{uid}").status_code == 200
        print("PACKAGED EXE UNCLEAR: OK")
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
