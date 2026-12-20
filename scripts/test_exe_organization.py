"""Test v1.9 del pacchetto: organizzazione (gruppi, stato, colore) dentro Sbobina.exe."""
from __future__ import annotations

import os
import shutil
import subprocess
import time
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parent.parent
EXE = Path(os.environ.get("SBOBBINA_EXE") or (ROOT / "dist" / "Sbobina" / "Sbobina.exe"))
DATA = ROOT / "data-test" / "exe-organization"
PORT = 8777
BASE = f"http://127.0.0.1:{PORT}"


def main() -> int:
    if DATA.exists():
        shutil.rmtree(DATA)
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
        assert "v1.21" in c.get("/").text
        c.patch("/api/settings", json={"file_model": "base", "audio_enhance": "off", "language": "it"})
        with open(ROOT / "testdata" / "formats" / "short2s.wav", "rb") as fh:
            r = c.post("/api/files/transcribe", files={"file": ("breve.wav", fh, "audio/wav")})
        assert r.status_code == 200, r.text[:300]
        jid = r.json()["job_id"]
        t0 = time.time()
        while True:
            j = c.get(f"/api/jobs/{jid}").json()
            if j["status"] in ("done", "error"):
                break
            if time.time() - t0 > 240:
                raise RuntimeError("timeout job")
            time.sleep(0.3)
        assert j["status"] == "done", j
        sid = j["session_id"]
        r = c.post("/api/groups", json={"name": "Gruppo Exe", "color": "#3f7d63"})
        print("gruppo:", r.status_code, r.json())
        assert r.status_code == 200
        gid = r.json()["group"]["id"]
        r = c.patch(f"/api/sessions/{sid}", json={
            "color": "#4b6cb7", "listen_status": "listened", "group_ids": [gid],
            "speaker_names": {"0": "Docente"}, "speaker_colors": {"0": "#a95b8b"},
        })
        print("patch sessione:", r.status_code, r.json()["session"].get("color"), r.json()["session"].get("speaker_names"))
        assert r.status_code == 200
        s = c.get(f"/api/sessions/{sid}").json()
        assert s["color"] == "#4b6cb7" and s["listen_status"] == "listened" and s["group_ids"] == [gid]
        assert s["speaker_names"] == {"0": "Docente"} and s["speaker_colors"] == {"0": "#a95b8b"}
        q = c.get("/api/sessions", params={"group": gid, "status": "listened"}).json()
        assert len(q["sessions"]) == 1 and q["groups"][0]["count"] == 1
        g = c.get("/api/groups").json()["groups"]
        assert len(g) == 1 and g[0]["name"] == "Gruppo Exe"
        print("gruppo dopo assegnazione:", g)
        print("PACKAGED EXE ORGANIZATION: OK")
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
