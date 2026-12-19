"""Test v1.9 del pacchetto: domande suggerite dentro Sbobina.exe."""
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
DATA = ROOT / "data-test" / "exe-suggestions"
PORT = 8780
BASE = f"http://127.0.0.1:{PORT}"
SID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc"


def main() -> int:
    if DATA.exists():
        shutil.rmtree(DATA)
    sdir = DATA / "sessions" / SID
    sdir.mkdir(parents=True)
    (sdir / "session.json").write_text(json.dumps({
        "id": SID, "title": "Domande suggerite nel pacchetto", "created_at": "2026-12-19T10:00:00+01:00",
        "duration": 6, "language": "it", "model": "base", "word_count": 20,
        "segments": [
            {"start": 0, "end": 3, "text": "La fotosintesi avviene sempre nelle piante verdi e in tutti gli organismi autotrofi.", "words": []},
            {"start": 3, "end": 6, "text": "La fase luminosa produce 30 molecole di ATP in 20 secondi.", "words": []},
        ],
        "study_questions": [
            {"text": "Che cos’è la fotosintesi?", "seg": 0, "kind_label": "Definizione", "kind": "curata"},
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
        r = c.get(f"/api/sessions/{SID}/suggestions")
        assert r.status_code == 200, r.text[:300]
        items = r.json()["suggestions"]
        print("suggestions:", [(x["kind"], x["timestamp"]) for x in items])
        assert items[0]["source"] == "curated" and items[0]["kind_label"] == "Definizione"
        assert items[0]["seg"] == 0 and items[0]["quote"].startswith("La fotosintesi")
        assert {"universale", "numero"} <= {x["kind"] for x in items}
        assert all(x["text"] and x["seg"] >= 0 for x in items)
        assert len(c.get(f"/api/sessions/{SID}/suggestions?limit=1").json()["suggestions"]) == 1
        print("PACKAGED EXE SUGGESTIONS: OK")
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
