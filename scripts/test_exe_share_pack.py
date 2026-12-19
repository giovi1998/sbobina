"""Test v1.18 del pacchetto: pacchetto di studio condiviso dentro Sbobina.exe."""
from __future__ import annotations

import io
import json
import os
import shutil
import subprocess
import time
import zipfile
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parent.parent
EXE = Path(os.environ.get("SBOBBINA_EXE") or (ROOT / "dist" / "Sbobina" / "Sbobina.exe"))
DATA = ROOT / "data-test" / "exe-share-pack"
PORT = 8786
BASE = f"http://127.0.0.1:{PORT}"
SID = "dddd5555-dddd-4ddd-8ddd-ddddddddddd5"


def main() -> int:
    if DATA.exists():
        shutil.rmtree(DATA)
    d = DATA / "sessions" / SID
    d.mkdir(parents=True)
    shutil.copyfile(ROOT / "testdata" / "formats" / "short2s.wav", d / "audio.wav")
    (d / "session.json").write_text(json.dumps({
        "id": SID, "title": "Pacchetto nel guscio", "created_at": "2026-12-19T10:00:00+01:00",
        "duration": 2, "language": "it", "model": "base", "word_count": 12, "tags": ["condivisa"],
        "segments": [{"start": 0, "end": 1, "text": "La fotosintesi avviene nei cloroplasti.", "words": []}],
        "study_questions": [{"text": "Che cos’è la fotosintesi?", "seg": 0, "kind_label": "Definizione"}],
        "status": "done",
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
        r = c.get(f"/api/sessions/{SID}/share")
        assert r.status_code == 200, r.text[:300]
        assert r.content[:4] == b"PK\x03\x04"
        with zipfile.ZipFile(io.BytesIO(r.content)) as z:
            names = z.namelist()
            print("zip files:", sorted(names))
            assert {"manifest.json", "session.json", "audio.wav"} <= set(names)
        r = c.post("/api/share/import", files={"file": ("condivisa.zip", r.content, "application/zip")})
        assert r.status_code == 200, r.text[:400]
        res = r.json()
        print("import:", res)
        assert res["session_id"] != SID
        sessions = c.get("/api/sessions").json()["sessions"]
        assert len(sessions) == 2
        assert c.get(f"/api/sessions/{res['session_id']}").json()["source"]["kind"] == "shared"
        bad = c.post("/api/share/import", files={"file": ("rotto.zip", b"not zip", "application/zip")})
        assert bad.status_code == 400
        print("PACKAGED EXE SHARE PACK: OK")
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
