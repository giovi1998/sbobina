"""Test v1.13 del pacchetto: Schema vivo dentro Sbobina.exe con microfono simulato."""
from __future__ import annotations

import os
import shutil
import subprocess
import time
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parent.parent
EXE = Path(os.environ.get("SBOBBINA_EXE") or (ROOT / "dist" / "Sbobina" / "Sbobina.exe"))
DATA = ROOT / "data-test" / "exe-live-schema"
PORT = 8784
BASE = f"http://127.0.0.1:{PORT}"


def main() -> int:
    if DATA.exists():
        shutil.rmtree(DATA)
    env = os.environ.copy()
    env["SBOBBINATRICE_DATA"] = str(DATA)
    env["SBOBBINATRICE_TEST_STREAM_WAV"] = str(ROOT / "testdata" / "live_demo.wav")
    env["SBOBBINATRICE_TEST_STREAM_SPEED"] = "4"
    env.pop("SBOBBINATRICE_MODELS", None)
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
        print("health:", h["version"])
        assert h["version"] == "1.20.0"
        assert c.get("/api/live/nope/schema").status_code == 404
        r = c.post("/api/live/start", json={"title": "Schema vivo nel pacchetto", "language": "it", "model": "base"})
        assert r.status_code == 200, r.text[:300]
        rec = r.json()
        rid = rec.get("id")
        print("live id:", rid, "status:", rec.get("status"))
        assert rid
        deadline = time.time() + 100
        schema = None
        while time.time() < deadline:
            q = c.get(f"/api/live/{rid}")
            if q.status_code == 200:
                st = q.json()
                if st.get("status") not in ("recording", "paused", "stopping"):
                    print("stato live:", st.get("status"), st.get("error"))
                    break
            try:
                sr = c.get(f"/api/live/{rid}/schema")
                if sr.status_code == 200:
                    schema = sr.json()["schema"]
                    topics = [t["text"] for t in schema.get("topics", [])]
                    if any("memoria" in x.lower() for x in topics):
                        print("schema topics:", topics)
                        break
            except Exception:
                pass
            time.sleep(0.5)
        assert schema is not None, "nessuna risposta schema"
        topics = [t["text"] for t in schema.get("topics", [])]
        print("schema finale:", schema)
        assert any("memoria" in x.lower() for x in topics), topics
        c.post(f"/api/live/{rid}/stop")
        print("PACKAGED EXE LIVE SCHEMA: OK")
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
