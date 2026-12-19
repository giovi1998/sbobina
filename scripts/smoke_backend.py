"""Smoke test del backend: upload → job → sessione → audio → export."""

from __future__ import annotations

import os
import shutil
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

DATA = ROOT / "data-test" / "smoke"
if DATA.exists():
    shutil.rmtree(DATA)
os.environ["SBOBBINATRICE_DATA"] = str(DATA)
os.environ["SBOBBINATRICE_MODELS"] = str(ROOT / "models")

from fastapi.testclient import TestClient  # noqa: E402

from app.server import create_app  # noqa: E402


def main() -> int:
    app = create_app()
    c = TestClient(app)
    print("health:", c.get("/api/health").json())
    meta = c.get("/api/meta").json()
    print("models:", [(m["id"], m["available"]) for m in meta["models"]])
    print("devices:", len(meta["devices"]), [d["name"] for d in meta["devices"][:2]])
    print("settings:", c.get("/api/settings").json())

    path = ROOT / "testdata" / "lezione_demo.mp3"
    with open(path, "rb") as fh:
        r = c.post("/api/files/transcribe", files={"file": ("lezione_demo.mp3", fh, "audio/mpeg")})
    print("upload:", r.status_code, r.text[:300])
    if r.status_code != 200:
        return 1
    job = r.json()
    jid = job["job_id"]
    seen = 0
    allsegs: list[dict] = []
    t0 = time.time()
    last = None
    while True:
        j = c.get(f"/api/jobs/{jid}", params={"from": seen}).json()
        if j["segments"]:
            allsegs += j["segments"]
            seen += len(j["segments"])
        line = (j["status"], j["phase"], j["progress"], j["stage"], j["segment_count"], j.get("eta_seconds"))
        if line != last:
            print(f"  {time.time()-t0:5.1f}s {line}")
            last = line
        if j["status"] in ("done", "error", "cancelled"):
            break
        time.sleep(0.4)
    print("final status:", j["status"], "error:", j.get("error"))
    print("streamed segments:", len(allsegs), "elapsed", round(time.time() - t0, 1))
    print("text:", " ".join(s["text"] for s in allsegs)[:500])

    sid = j["session_id"]
    s = c.get(f"/api/sessions/{sid}").json()
    print("session:", s["title"], s["duration"], s["language"], len(s["segments"]), s["word_count"], len(s["peaks"]))
    print("source:", s["source"])
    print("word sample:", s["segments"][0]["words"][:3])

    r = c.get(f"/api/sessions/{sid}/audio", headers={"Range": "bytes=0-999"})
    print("range:", r.status_code, len(r.content), r.headers.get("content-range"), r.headers.get("accept-ranges"))
    r = c.get(f"/api/sessions/{sid}/audio")
    print("audio:", r.status_code, len(r.content), r.headers.get("content-length"))

    for fmt in ("txt", "srt", "vtt", "md", "json"):
        r = c.get(f"/api/sessions/{sid}/export", params={"fmt": fmt})
        print("export", fmt, r.status_code, len(r.content), r.headers.get("content-type"), r.headers.get("content-disposition"))
    print("srt preview:", c.get(f"/api/sessions/{sid}/export", params={"fmt": "srt"}).text[:260].replace("\n", " | "))

    r = c.patch(f"/api/sessions/{sid}", json={"title": "Fotosintesi — lezione 1"})
    print("rename:", r.status_code, r.json()["summary"]["title"])
    print("sessions:", [(x["title"], round(x["duration"], 1), x["segment_count"]) for x in c.get("/api/sessions").json()["sessions"]])

    r = c.delete(f"/api/sessions/{sid}")
    print("delete:", r.status_code, r.json(), "remaining:", len(c.get("/api/sessions").json()["sessions"]))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
