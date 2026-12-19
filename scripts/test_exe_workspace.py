"""Test del pacchetto v1.1: hardware, documento, immagini, PDF e annotazioni dal vero Sbobina.exe."""
from __future__ import annotations

import os
import shutil
import subprocess
import time
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parent.parent
EXE = Path(os.environ.get("SBOBBINA_EXE") or (ROOT / "dist" / "Sbobina" / "Sbobina.exe"))
DATA = ROOT / "data-test" / "exe-workspace"
PORT = 8775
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
        assert h["version"] == "1.20.0"
        meta = c.get("/api/meta").json()
        hw = meta["hardware"]
        print("hw:", hw["cpu_name"], "| thread", hw["threads"], "| RAM", hw["ram_total_gb"], "| GPU", [g["name"] for g in hw["gpus"]], "| rec", hw["recommended"])
        assert hw["threads"] >= 1 and hw["recommended"]["file_model"]
        s0 = c.get("/api/settings").json()["settings"]
        print("prime impostazioni:", s0["file_model"], s0["live_model"])
        assert s0["file_model"] == hw["recommended"]["file_model"]
        r = c.post("/api/hardware/refresh")
        print("hardware refresh:", r.status_code, r.json()["threads"])
        assert r.status_code == 200
        c.patch("/api/settings", json={"file_model": "base"})

        wav = ROOT / "testdata" / "formats" / "short2s.wav"
        pdf = ROOT / "testdata" / "slide_di_prova.pdf"
        with open(wav, "rb") as wf, open(pdf, "rb") as pf:
            r = c.post("/api/files/transcribe", files=[
                ("file", ("lezione_breve.wav", wf, "audio/wav")),
                ("pdf", ("slide_di_prova.pdf", pf, "application/pdf")),
            ])
        print("upload wav+pdf:", r.status_code)
        assert r.status_code == 200
        jid = r.json()["job_id"]
        t0 = time.time()
        while True:
            j = c.get(f"/api/jobs/{jid}").json()
            if j["status"] in ("done", "error"):
                break
            if time.time() - t0 > 180:
                raise RuntimeError("timeout")
            time.sleep(0.3)
        print("job:", j["status"], "segs", j["segment_count"], "err", j["error"])
        assert j["status"] == "done"
        sid = j["session_id"]
        sess = c.get(f"/api/sessions/{sid}").json()
        print("pdf:", sess.get("pdf"))
        assert sess["pdf"]["pages"] == 3
        print("audio_enhance:", (sess.get("audio_enhance") or {}).get("mode"))
        assert (sess.get("audio_enhance") or {}).get("mode") == "balanced"
        assert (sess.get("audio_enhance") or {}).get("denoise") is True

        notes = c.get(f"/api/sessions/{sid}/notes").json()
        print("notes html len", len(notes["html"]), "strokes", len(notes["strokes"]))
        assert "<h1>" in notes["html"]
        r = c.put(f"/api/sessions/{sid}/notes", json={"html": notes["html"] + "<p>Appunto dal pacchetto</p>",
                                                    "strokes": [{"tool": "pen", "color": "#c2533b", "width": 3, "points": [[10, 20], [30, 40], [80, 50]]}]})
        assert r.status_code == 200
        n2 = c.get(f"/api/sessions/{sid}/notes").json()
        assert "Appunto dal pacchetto" in n2["html"] and len(n2["strokes"]) == 1

        img = (ROOT / "testdata" / "immagine_prova.png").read_bytes()
        r = c.post(f"/api/sessions/{sid}/assets", files={"file": ("prova.png", img, "image/png")})
        print("asset:", r.status_code, r.json().get("url", "")[-40:])
        assert r.status_code == 200
        g = c.get(r.json()["url"])
        assert g.status_code == 200 and g.headers["content-type"] == "image/png" and g.content == img

        pg = c.get(f"/api/sessions/{sid}/pdf/pages/1.png")
        print("pdf page1:", pg.status_code, pg.headers.get("content-type"), len(pg.content))
        assert pg.status_code == 200 and pg.content[:4] == b"\x89PNG"
        assert c.get(f"/api/sessions/{sid}/pdf/pages/4.png").status_code == 404
        r = c.put(f"/api/sessions/{sid}/pdf_notes", json={"pages": {"1": {
            "strokes": [{"tool": "highlighter", "color": "#f2ce55", "width": 0.02, "points": [[0.1, 0.2], [0.6, 0.2]]}],
            "texts": [{"id": "t1", "x": 0.2, "y": 0.5, "w": 0.3, "text": "Nota sul PDF dal pacchetto"}],
        }}})
        assert r.status_code == 200
        pn = c.get(f"/api/sessions/{sid}/pdf_notes").json()
        assert pn["pages"]["1"]["texts"][0]["text"] == "Nota sul PDF dal pacchetto"
        assert pn["pages"]["1"]["strokes"][0]["tool"] == "highlighter"
        pg2 = c.get(f"/api/sessions/{sid}/pdf/pages/2.png")
        assert pg2.status_code == 200 and len(pg2.content) > 5000
        print("PACKAGED EXE WORKSPACE: OK")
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
            print(log.read_text(encoding="utf-8", errors="replace")[-800:])


if __name__ == "__main__":
    raise SystemExit(main())



