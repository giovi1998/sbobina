"""Test del motore live con microfono simulato (stream WAV a velocità aumentata)."""

from __future__ import annotations

import os
import shutil
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
DATA = ROOT / "data-test" / "live-engine"
if DATA.exists():
    shutil.rmtree(DATA)
os.environ["SBOBBINATRICE_DATA"] = str(DATA)
os.environ["SBOBBINATRICE_MODELS"] = str(ROOT / "models")
os.environ["SBOBBINATRICE_TEST_STREAM_WAV"] = str(ROOT / "testdata" / "live_demo.wav")
os.environ["SBOBBINATRICE_TEST_STREAM_SPEED"] = "3"

from fastapi.testclient import TestClient  # noqa: E402

from app.server import create_app  # noqa: E402


def run(name: str, *, pause_at: float | None = None, pause_for: float = 1.2) -> dict | None:
    app = create_app()
    c = TestClient(app)
    r = c.post("/api/live/start", json={"title": name, "language": "it", "model": "base"})
    print("start:", r.status_code, str(r.text)[:300])
    if r.status_code != 200:
        return None
    st = r.json()
    rec_id = st["id"]
    seen = 0
    allsegs: list[dict] = []
    t0 = time.time()
    last_print = 0
    paused_done = False
    while True:
        q = c.get(f"/api/live/{rec_id}", params={"from": seen}).json()
        if q.get("segments"):
            allsegs.extend(q["segments"])
            seen += len(q["segments"])
        now = time.time()
        if now - last_print > 1.0:
            last_print = now
            print(
                f"  {now - t0:5.1f}s {q['status']:9s} elapsed={q['elapsed']:5.1f} "
                f"lvl={q['level']:.2f} segs={q['segment_count']} interim={len(q['interim'])} "
                f"loading={q['loading_model']} err={q['error']}"
            )
            if q.get("interim"):
                print("     interim:", q["interim"][:120])
        if pause_at is not None and not paused_done and q["elapsed"] >= pause_at and q["status"] == "recording":
            paused_done = True
            p = c.post(f"/api/live/{rec_id}/pause").json()
            print("  PAUSE:", p["status"], "elapsed", p["elapsed"])
            time.sleep(pause_for)
            print("  during pause:", c.get(f"/api/live/{rec_id}").json()["status"], c.get(f"/api/live/{rec_id}").json()["elapsed"])
            rr = c.post(f"/api/live/{rec_id}/resume").json()
            print("  RESUME:", rr["status"], "elapsed", rr["elapsed"])
        if q["status"] in ("done", "error", "cancelled"):
            break
        time.sleep(0.3)
    print("final:", q["status"], "elapsed", q["elapsed"], "segs", q["segment_count"], "error", q["error"])
    print("text:", " ".join(s["text"] for s in allsegs)[:400])
    if q["status"] == "done":
        sid = q["session_id"]
        session = c.get(f"/api/sessions/{sid}").json()
        print("session:", session["title"], session["duration"], "lang", session["language"], "segs", len(session["segments"]), "words", session["word_count"], "peaks", len(session["peaks"]))
        first = session["segments"][0]
        print("first seg:", first["start"], first["end"], first["text"][:80], "words:", len(first.get("words", [])))
        if any(s.get("words") for s in session["segments"]):
            print("word sample:", next(s["words"][:3] for s in session["segments"] if s.get("words")))
        return session
    return None


if __name__ == "__main__":
    print("=== LIVE BASE ===")
    s1 = run("Live test")
    print("\n=== LIVE CON PAUSA ===")
    s2 = run("Live pausa", pause_at=2.0, pause_for=1.2)
    if s1 and s2:
        print("durations:", s1["duration"], s2["duration"], "delta", round(s1["duration"] - s2["duration"], 2))
    print("OK" if s1 else "FAILED")
