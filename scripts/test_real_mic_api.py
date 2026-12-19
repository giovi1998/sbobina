"""Test del percorso microfono reale tramite API del server di sviluppo (8765)."""
from __future__ import annotations

import sys
import time

import httpx

BASE = "http://127.0.0.1:8765"
c = httpx.Client(base_url=BASE, timeout=60)

r = c.post("/api/live/start", json={"title": "Test microfono reale", "model": "base", "language": "it"})
print("start:", r.status_code, r.text[:400])
if r.status_code != 200:
    sys.exit(1)
rec_id = r.json()["id"]
t0 = time.time()
last = 0.0
while time.time() - t0 < 2.8:
    st = c.get(f"/api/live/{rec_id}").json()
    if time.time() - last > 0.7:
        last = time.time()
        print(f"  {time.time()-t0:4.1f}s status={st['status']} elapsed={st['elapsed']} level={st['level']} device={st['audio_device_name']!r} segs={st['segment_count']} err={st['error']}")
    time.sleep(0.2)
st = c.post(f"/api/live/{rec_id}/stop").json()
print("stop:", st["status"])
deadline = time.time() + 90
while time.time() < deadline:
    st = c.get(f"/api/live/{rec_id}").json()
    if st["status"] in ("done", "error"):
        break
    time.sleep(0.4)
print("final:", st["status"], "elapsed", st["elapsed"], "segs", st["segment_count"], "err", st["error"])
if st["status"] == "done":
    s = c.get(f"/api/sessions/{st['session_id']}").json()
    print("session:", s["title"], s["duration"], "source:", s["source"], "segments:", len(s["segments"]), "text:", " ".join(x["text"] for x in s["segments"])[:200])
    if not s["segments"]:
        # pulizia: test senza parlato
        print("delete test session:", c.delete(f"/api/sessions/{s['id']}").status_code)
print("health:", c.get("/api/health").json())
