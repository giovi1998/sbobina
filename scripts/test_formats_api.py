"""Verifica il pipeline completo su MP4 e la gestione degli errori per file non audio."""
from __future__ import annotations

import os
import shutil
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
DATA = ROOT / "data-test" / "formats-api"
if DATA.exists():
    shutil.rmtree(DATA)
os.environ["SBOBBINATRICE_DATA"] = str(DATA)
os.environ["SBOBBINATRICE_MODELS"] = str(ROOT / "models")

from fastapi.testclient import TestClient  # noqa: E402

from app.server import create_app  # noqa: E402

app = create_app()
c = TestClient(app)
print("set model base:", c.patch("/api/settings", json={"file_model": "base"}).status_code)


def wait(job_id: str) -> dict:
    seen = 0
    t0 = time.time()
    while True:
        j = c.get(f"/api/jobs/{job_id}", params={"from": seen}).json()
        seen += len(j.get("segments") or [])
        if j["status"] in ("done", "error", "cancelled"):
            return j
        if time.time() - t0 > 120:
            raise RuntimeError("timeout")
        time.sleep(0.3)


with open(ROOT / "testdata" / "formats" / "test_video.mp4", "rb") as fh:
    r = c.post("/api/files/transcribe", files={"file": ("lezione_video.mp4", fh, "video/mp4")})
print("upload mp4:", r.status_code)
j = wait(r.json()["job_id"])
print("mp4 job:", j["status"], "segs", j["segment_count"], "duration", j["duration"], "lang", j["language"], "err", j["error"])
if j["status"] == "done":
    s = c.get(f"/api/sessions/{j['session_id']}").json()
    print("  title:", s["title"], "| source:", s["source"], "| text:", " ".join(x["text"] for x in s["segments"])[:200])
    print("  words:", s["word_count"], "peaks:", len(s["peaks"]), "first word:", s["segments"][0]["words"][0])
    r = c.get(f"/api/sessions/{s['id']}/audio", headers={"Range": "bytes=0-99"})
    print("  range:", r.status_code, len(r.content), r.headers.get("content-range"))
    assert j["status"] == "done" and j["segment_count"] >= 1 and abs(j["duration"] - 8.0) < 0.2
    assert s["source"]["kind"] == "file" and s["source"]["ext"] == "mp4"

fake = ROOT / "data-test" / "not_audio.txt"
fake.write_text("questo non è un file audio", encoding="utf-8")
with open(fake, "rb") as fh:
    r = c.post("/api/files/transcribe", files={"file": ("appunti.txt", fh, "text/plain")})
print("upload non-audio:", r.status_code)
j2 = wait(r.json()["job_id"])
print("non-audio job:", j2["status"], "error:", j2["error"])
assert j2["status"] == "error" and j2["error"]
print("sessions after error:", [x["title"] for x in c.get("/api/sessions").json()["sessions"]])
print("OK")
