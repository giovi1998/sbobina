"""Test v1.9 del pacchetto: confronto automatico generico dentro Sbobina.exe."""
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
DATA = ROOT / "data-test" / "exe-comparison-auto"
PORT = 8778
BASE = f"http://127.0.0.1:{PORT}"
SID = "77777777-7777-4777-8777-777777777777"


def main() -> int:
    if DATA.exists():
        shutil.rmtree(DATA)
    sdir = DATA / "sessions" / SID
    sdir.mkdir(parents=True)
    session = {
        "id": SID, "title": "Confronto automatico nel pacchetto", "created_at": "2026-12-19T10:00:00+01:00",
        "duration": 9, "language": "it", "model": "base", "word_count": 20, "tags": [], "segments": [
            {"start": 0, "end": 3, "text": "La fotosintesi clorofilliana trasforma la luce solare in energia chimica.", "words": []},
            {"start": 3, "end": 6, "text": "La fase luminosa dipende dalla luce e produce ATP e NADPH.", "words": []},
            {"start": 6, "end": 9, "text": "Oggi parliamo delle foglie in autunno, un argomento che non è nelle slide.", "words": []},
        ],
    }
    (sdir / "session.json").write_text(json.dumps(session, ensure_ascii=False), encoding="utf-8")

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
        with open(ROOT / "testdata" / "slide_di_prova.pdf", "rb") as fh:
            r = c.post(f"/api/sessions/{SID}/pdf", files={"file": ("slide_di_prova.pdf", fh, "application/pdf")})
        assert r.status_code == 200, r.text[:300]
        r = c.post(f"/api/sessions/{SID}/comparison/generate")
        print("generate:", r.status_code)
        assert r.status_code == 200, r.text[:300]
        cmp = r.json()["comparison"]
        print("counts:", {k: len(cmp.get(k) or []) for k in ("aggiunte_audio", "differenze", "solo_dispense", "conferme")})
        assert cmp["meta"]["automatico"] is True
        assert len(cmp["conferme"]) >= 1 and len(cmp["solo_dispense"]) >= 1 and len(cmp["aggiunte_audio"]) >= 1
        assert not any(f["key"] == "dispensa_annotata" for f in cmp["files"])
        rep = c.get(f"/api/sessions/{SID}/comparison/file/report_html")
        assert rep.status_code == 200 and "Confronto automatico" in rep.text
        orig = c.get(f"/api/sessions/{SID}/comparison/file/dispensa_originale")
        assert orig.status_code == 200 and orig.content[:4] == b"%PDF"
        print("PACKAGED EXE COMPARISON AUTO: OK")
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
            print(log.read_text(encoding="utf-8", errors="replace")[-500:])


if __name__ == "__main__":
    raise SystemExit(main())
