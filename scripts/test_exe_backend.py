"""Test del pacchetto distribuito: avvia Sbobina.exe (--no-window) e usa le API con i modelli inclusi."""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parent.parent
EXE = ROOT / "dist" / "Sbobina" / "Sbobina.exe"
DATA = ROOT / "data-test" / "exe-full"
PORT = 8773
BASE = f"http://127.0.0.1:{PORT}"


def main() -> int:
    if DATA.exists():
        shutil.rmtree(DATA)
    env = os.environ.copy()
    env["SBOBBINATRICE_DATA"] = str(DATA)
    for k in ("SBOBBINATRICE_MODELS", "SBOBBINATRICE_TEST_STREAM_WAV", "SBOBBINATRICE_TEST_STREAM_SPEED"):
        env.pop(k, None)
    p = subprocess.Popen(
        [str(EXE), "--no-window", "--port", str(PORT)],
        cwd=str(ROOT), env=env, stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    print("exe pid", p.pid)
    try:
        c = httpx.Client(base_url=BASE, timeout=60)
        waited = 0.0
        while waited < 40:
            if p.poll() is not None:
                print("exe uscito prematuramente, codice", p.returncode)
                return 1
            try:
                h = c.get("/api/health")
                if h.status_code == 200:
                    break
            except Exception:
                pass
            time.sleep(0.4)
            waited += 0.4
        else:
            print("health mai risposto")
            return 1
        print(f"health dopo {waited:.1f}s:", h.json())
        meta = c.get("/api/meta").json()
        print("data_dir:", meta["data_dir"])
        print("models_dir:", meta["models_dir"])
        for m in meta["models"]:
            print(f"  {m['id']:6s} available={m['available']} size={m['size']} path={m.get('path')}")
        assert len(meta["devices"]) >= 1, "microfoni non rilevati"
        print("devices:", len(meta["devices"]), meta["devices"][0]["name"])

        r = c.patch("/api/settings", json={"file_model": "base"})
        print("settings patch:", r.status_code, r.json()["settings"]["file_model"])

        mp4 = ROOT / "testdata" / "formats" / "test_video.mp4"
        with open(mp4, "rb") as fh:
            r = c.post("/api/files/transcribe", files={"file": ("video_lezione.mp4", fh, "video/mp4")})
        print("upload:", r.status_code)
        job = r.json()
        jid = job["job_id"]
        seen = 0
        t0 = time.time()
        while True:
            j = c.get(f"/api/jobs/{jid}", params={"from": seen}).json()
            seen += len(j.get("segments") or [])
            if j["status"] in ("done", "error", "cancelled"):
                break
            if time.time() - t0 > 180:
                print("timeout job")
                return 1
            time.sleep(0.4)
        print(f"job {j['status']} in {time.time()-t0:.1f}s, segs={j['segment_count']} duration={j['duration']} err={j['error']}")
        if j["status"] != "done":
            return 1
        s = c.get("/api/sessions/" + j["session_id"]).json()
        print("title:", s["title"], "| language:", s["language"], "| words:", s["word_count"], "| peaks:", len(s["peaks"]))
        print("text:", " ".join(x["text"] for x in s["segments"])[:260])
        assert s["word_count"] > 0 and abs(s["duration"] - 8.0) < 0.2
        r = c.get(f"/api/sessions/{s['id']}/export", params={"fmt": "srt"})
        print("export srt:", r.status_code, len(r.content), r.text[:80].replace("\n", " | "))
        assert r.status_code == 200 and "-->" in r.text
        r = c.get(f"/api/sessions/{s['id']}/audio", headers={"Range": "bytes=0-1023"})
        print("audio range:", r.status_code, len(r.content), r.headers.get("content-range"))
        assert r.status_code == 206 and len(r.content) == 1024
        r = c.get(f"/api/sessions/{s['id']}/export", params={"fmt": "json"})
        assert r.status_code == 200
        r = c.delete(f"/api/sessions/{s['id']}")
        print("delete:", r.status_code, r.json())
        print("sessions:", c.get("/api/sessions").json()["sessions"])
        h = c.get("/api/health").json()
        print("final health:", h)
        print("PACKAGED EXE BACKEND: OK")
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
            tail = log.read_text(encoding="utf-8", errors="replace")[-1500:]
            print("--- log tail ---")
            print(tail)


if __name__ == "__main__":
    raise SystemExit(main())
