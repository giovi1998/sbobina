"""Verifica che l'anteprima interim compaia a velocità reale (1x)."""
from __future__ import annotations

import os
import shutil
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
DATA = ROOT / "data-test" / "live-interim"
if DATA.exists():
    shutil.rmtree(DATA)
os.environ["SBOBBINATRICE_DATA"] = str(DATA)
os.environ["SBOBBINATRICE_MODELS"] = str(ROOT / "models")
os.environ["SBOBBINATRICE_TEST_STREAM_WAV"] = str(ROOT / "testdata" / "live_demo.wav")
os.environ["SBOBBINATRICE_TEST_STREAM_SPEED"] = "1"

from fastapi.testclient import TestClient  # noqa: E402
from app.server import create_app  # noqa: E402

app = create_app()
c = TestClient(app)
r = c.post("/api/live/start", json={"title": "Interim test", "language": "it", "model": "base"})
print("start", r.status_code)
rec_id = r.json()["id"]
seen = 0
max_interim = 0
seen_interim_examples: list[str] = []
t0 = time.time()
last_print = 0
while True:
    q = c.get(f"/api/live/{rec_id}", params={"from": seen}).json()
    if q.get("segments"):
        seen += len(q["segments"])
    if q.get("interim"):
        if len(q["interim"]) > max_interim:
            max_interim = len(q["interim"])
        if not seen_interim_examples or (len(seen_interim_examples) < 3 and q["interim"] != seen_interim_examples[-1]):
            seen_interim_examples.append(q["interim"])
    now = time.time()
    if now - last_print > 1.5:
        last_print = now
        print(f"{now - t0:5.1f}s {q['status']:9s} elapsed={q['elapsed']:5.1f} segs={q['segment_count']} interim[{len(q['interim'])}]={q.get('interim','')[:90]!r} loading={q['loading_model']}")
    if q["status"] in ("done", "error", "cancelled"):
        break
    time.sleep(0.25)
print("max_interim:", max_interim)
print("examples:", seen_interim_examples[:3])
print("status:", q["status"], "segments:", q["segment_count"], "err:", q.get("error"))
