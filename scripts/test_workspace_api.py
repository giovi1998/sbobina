"""Test API: hardware, documento modificabile, immagini, PDF e annotazioni PDF."""
from __future__ import annotations

import io
import os
import shutil
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
DATA = ROOT / "data-test" / "workspace-api"
if DATA.exists():
    shutil.rmtree(DATA)
os.environ["SBOBBINATRICE_DATA"] = str(DATA)
os.environ["SBOBBINATRICE_MODELS"] = str(ROOT / "models")

from fastapi.testclient import TestClient  # noqa: E402
from PIL import Image  # noqa: E402

from app.server import create_app  # noqa: E402


def wait_done(c: TestClient, job_id: str) -> dict:
    t0 = time.time()
    while True:
        j = c.get(f"/api/jobs/{job_id}").json()
        if j["status"] in ("done", "error", "cancelled"):
            return j
        if time.time() - t0 > 180:
            raise RuntimeError("timeout job")
        time.sleep(0.3)


def main() -> int:
    app = create_app()
    c = TestClient(app)

    print("1. Hardware e primo avvio")
    meta = c.get("/api/meta").json()
    hw = meta["hardware"]
    print("   CPU:", hw["cpu_name"], "| thread:", hw["threads"], "| fisici:", hw["physical_cores"])
    print("   RAM:", hw["ram_total_gb"], "GB | libera:", hw["ram_available_gb"], "GB")
    print("   GPU:", hw["gpus"], "| usabile:", hw["gpu_usable"])
    print("   accelerazione:", hw["acceleration"], "| disco libero GB:", hw["disk_free_gb"])
    print("   consigliati:", hw["recommended"])
    assert hw["threads"] >= 1 and hw["ram_total_gb"] > 0
    assert len(hw["gpus"]) >= 1 and hw["gpu_usable"] is False
    assert hw["recommended"]["file_model"] in ("tiny", "base", "small", "medium")
    s = c.get("/api/settings").json()["settings"]
    print("   impostazioni iniziali:", s["file_model"], s["live_model"])
    assert (DATA / "settings.json").exists(), "settings.json creato al primo avvio"
    assert s["file_model"] == hw["recommended"]["file_model"]
    assert s["live_model"] == hw["recommended"]["live_model"]
    hw2 = c.post("/api/hardware/refresh").json()
    assert hw2["threads"] == hw["threads"]
    print("   /api/hardware/refresh OK")

    print("2. Trascrizione di prova (base, 8s)")
    c.patch("/api/settings", json={"file_model": "base"})
    with open(ROOT / "testdata" / "formats" / "test_video.mp4", "rb") as fh:
        r = c.post("/api/files/transcribe", files={"file": ("lezione.pdf.mp4", fh, "video/mp4")})
    assert r.status_code == 200
    j = wait_done(c, r.json()["job_id"])
    print("   job:", j["status"], j["segment_count"], "segs", j["duration"], "s")
    assert j["status"] == "done"
    sid = j["session_id"]
    session = c.get(f"/api/sessions/{sid}").json()
    assert session.get("pdf") is None

    print("3. Documento generato e modificabile")
    notes = c.get(f"/api/sessions/{sid}/notes").json()
    print("   html len:", len(notes["html"]), "| strokes:", len(notes["strokes"]))
    assert "<h1>lezione.pdf</h1>" in notes["html"] or "<h1>" in notes["html"]
    assert "Buongiorno a tutti" in notes["html"]
    assert notes["strokes"] == []
    assert (DATA / "sessions" / sid / "notes.json").exists()
    new_html = notes["html"] + "<h2>Appunti miei</h2><p>La fotosintesi è <strong>importante</strong>.</p>"
    strokes = [
        {"tool": "pen", "color": "#c2533b", "width": 3.5, "points": [[100, 120.5], [130, 150], [220, 170]]},
        {"tool": "highlighter", "color": "#f2ce55", "width": 14, "points": [[50, 60], [450, 60]]},
    ]
    r = c.put(f"/api/sessions/{sid}/notes", json={"html": new_html, "strokes": strokes})
    print("   PUT notes:", r.status_code, r.json())
    assert r.status_code == 200 and r.json()["ok"]
    back = c.get(f"/api/sessions/{sid}/notes").json()
    assert back["html"] == new_html and len(back["strokes"]) == 2
    assert back["strokes"][0]["points"][0] == [100, 120.5]
    bad = c.put(f"/api/sessions/{sid}/notes", json={"html": new_html, "strokes": "non-una-lista"})
    print("   PUT notes non valido →", bad.status_code)
    assert bad.status_code == 400

    print("4. Immagini nel documento")
    buf = io.BytesIO()
    Image.new("RGB", (120, 60), (220, 90, 50)).save(buf, "PNG")
    png = buf.getvalue()
    r = c.post(f"/api/sessions/{sid}/assets", files={"file": ("banner.png", png, "image/png")})
    print("   upload:", r.status_code, r.json())
    assert r.status_code == 200
    asset = r.json()
    assert asset["url"].startswith(f"/api/sessions/{sid}/assets/") and asset["size"] == len(png)
    g = c.get(asset["url"])
    assert g.status_code == 200 and g.headers["content-type"] == "image/png" and g.content == png
    bad = c.post(f"/api/sessions/{sid}/assets", files={"file": ("fake.png", b"not an image", "image/png")})
    print("   upload non-immagine →", bad.status_code, bad.json().get("detail"))
    assert bad.status_code == 400
    bad2 = c.post(f"/api/sessions/{sid}/assets", files={"file": ("evil.svg", b"<svg/>", "image/svg+xml")})
    assert bad2.status_code == 400

    print("5. PDF: allegato, pagine renderizzate, annotazioni")
    pdf_file = ROOT / "testdata" / "slide_di_prova.pdf"
    with open(pdf_file, "rb") as fh:
        r = c.post(f"/api/sessions/{sid}/pdf", files={"file": ("slide_di_prova.pdf", fh, "application/pdf")})
    print("   attach:", r.status_code, r.json().get("pdf"))
    assert r.status_code == 200 and r.json()["pdf"]["pages"] == 3
    session = c.get(f"/api/sessions/{sid}").json()
    assert session["pdf"]["pages"] == 3 and session["pdf"]["name"] == "slide_di_prova.pdf"
    pg = c.get(f"/api/sessions/{sid}/pdf/pages/1.png")
    print("   page 1 png:", pg.status_code, pg.headers.get("content-type"), len(pg.content), pg.content[:8])
    assert pg.status_code == 200 and pg.headers["content-type"] == "image/png"
    assert pg.content[:8] == b"\x89PNG\r\n\x1a\n" and len(pg.content) > 5000
    assert c.get(f"/api/sessions/{sid}/pdf/pages/4.png").status_code == 404
    assert c.get(f"/api/sessions/{sid}/pdf_notes").json()["pages"] == {}
    payload = {
        "pages": {
            "1": {
                "strokes": [
                    {"tool": "pen", "color": "#c2533b", "width": 0.004, "points": [[0.1, 0.1], [0.2, 0.2], [0.3, 0.22]]},
                    {"tool": "highlighter", "color": "#f2ce55", "width": 0.02, "points": [[0.1, 0.3], [0.7, 0.3]]},
                ],
                "texts": [{"id": "nota1", "x": 0.15, "y": 0.4, "w": 0.35, "text": "Da ripassare: fase luminosa"}],
            },
            "2": {"strokes": [], "texts": [{"x": 0.1, "y": 0.1, "text": "Pagina 2"}]},
            "9": {"strokes": [{"points": [[0.1, 0.1], [0.2, 0.2]]}]},
        }
    }
    r = c.put(f"/api/sessions/{sid}/pdf_notes", json=payload)
    print("   PUT pdf_notes:", r.status_code, r.json())
    assert r.status_code == 200
    pn = c.get(f"/api/sessions/{sid}/pdf_notes").json()
    print("   pagine annotate:", list(pn["pages"].keys()), "stroke1:", len(pn["pages"]["1"]["strokes"]), "testi:", len(pn["pages"]["1"]["texts"]))
    assert "1" in pn["pages"] and "2" in pn["pages"] and "9" not in pn["pages"]
    assert len(pn["pages"]["1"]["strokes"]) == 2 and len(pn["pages"]["1"]["texts"]) == 1
    assert pn["pages"]["1"]["strokes"][0]["points"][-1] == [0.3, 0.22]
    assert c.put(f"/api/sessions/{sid}/pdf_notes", json={"pages": []}).status_code == 400

    print("6. Upload audio + PDF insieme")
    with open(ROOT / "testdata" / "formats" / "short2s.wav", "rb") as wav_fh, open(pdf_file, "rb") as pdf_fh:
        r = c.post(
            "/api/files/transcribe",
            files=[
                ("file", ("breve.wav", wav_fh, "audio/wav")),
                ("pdf", ("slide_di_prova.pdf", pdf_fh, "application/pdf")),
            ],
        )
    print("   upload con pdf:", r.status_code, str(r.text)[:120])
    assert r.status_code == 200
    j2 = wait_done(c, r.json()["job_id"])
    print("   job:", j2["status"], j2.get("error"))
    assert j2["status"] == "done"
    s2 = c.get(f"/api/sessions/{j2['session_id']}").json()
    print("   sessione:", s2["title"], "| pdf:", s2.get("pdf"), "| durata:", s2["duration"])
    assert s2.get("pdf", {}).get("pages") == 3
    n2 = c.get(f"/api/sessions/{j2['session_id']}/notes").json()
    assert "Buongiorno" in n2["html"] or len(n2["html"]) > 100
    assert c.get(f"/api/sessions/{j2['session_id']}/pdf/pages/2.png").status_code == 200

    print("7. PDF non valido e rimozione")
    with open(ROOT / "testdata" / "formats" / "short2s.wav", "rb") as wav_fh:
        r = c.post(
            "/api/files/transcribe",
            files=[
                ("file", ("breve2.wav", wav_fh, "audio/wav")),
                ("pdf", ("rotto.pdf", b"not a real pdf", "application/pdf")),
            ],
        )
    print("   upload con PDF rotto →", r.status_code, r.json().get("detail"))
    assert r.status_code == 400
    assert c.get("/api/health").json()["active_jobs"] == 0
    r = c.delete(f"/api/sessions/{sid}/pdf")
    print("   delete pdf →", r.status_code, "pdf" in r.json()["session"])
    assert r.status_code == 200 and "pdf" not in r.json()["session"]
    assert c.get(f"/api/sessions/{sid}/pdf/pages/1.png").status_code == 404
    assert c.get(f"/api/sessions/{sid}/pdf_notes").json()["pages"] == {}
    print("WORKSPACE API: OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
