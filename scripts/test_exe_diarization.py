"""Test v1.8 del pacchetto: sherpa-onnx incluso e diarizzazione funzionante nell'exe."""
from __future__ import annotations

import os
import shutil
import subprocess
import time
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parent.parent
EXE = Path(os.environ.get("SBOBBINA_EXE") or (ROOT / "dist" / "Sbobina" / "Sbobina.exe"))
DATA = ROOT / "data-test" / "exe-diarization"
PORT = 8776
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
        c.patch("/api/settings", json={"file_model": "base", "audio_enhance": "off", "language": "it"})
        with open(ROOT / "testdata" / "diarization_demo.wav", "rb") as fh:
            r = c.post("/api/files/transcribe", files={"file": ("diarization_demo.wav", fh, "audio/wav")})
        assert r.status_code == 200, r.text[:300]
        jid = r.json()["job_id"]
        t0 = time.time()
        while True:
            j = c.get(f"/api/jobs/{jid}").json()
            if j["status"] in ("done", "error"):
                break
            if time.time() - t0 > 240:
                raise RuntimeError("timeout job")
            time.sleep(0.4)
        print("trascrizione:", j["status"], "frasi", j["segment_count"])
        assert j["status"] == "done", j
        sid = j["session_id"]
        st = c.get(f"/api/sessions/{sid}/diarization").json()
        print("stato diarization prima:", st)
        assert st["state"] == "available", st
        r = c.post(f"/api/sessions/{sid}/diarize")
        print("POST diarize:", r.status_code, r.json())
        assert r.status_code == 200 and r.json()["state"] == "running"
        t0 = time.time()
        while True:
            st = c.get(f"/api/sessions/{sid}/diarization").json()
            if st.get("state") in ("done", "error"):
                break
            if time.time() - t0 > 300:
                raise RuntimeError("timeout diarization")
            time.sleep(1.0)
        print("diarization nel bundle:", st.get("state"), "voci", st.get("speaker_count"), "in", round(time.time() - t0, 1), "s")
        assert st.get("state") == "done" and st.get("speaker_count", 0) >= 2, st
        s = c.get(f"/api/sessions/{sid}").json()
        have = [x.get("speaker") for x in s["segments"]]
        assert any(v is not None for v in have)
        assert "Interlocutore 1" in c.get(f"/api/sessions/{sid}/export?fmt=txt").text
        print("PACKAGED EXE DIARIZATION: OK")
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
            print(log.read_text(encoding="utf-8", errors="replace")[-700:])


if __name__ == "__main__":
    raise SystemExit(main())
