"""Test v1.8: diarizzazione (interlocutori) via API + assegnazione alle frasi."""
from __future__ import annotations

import os
import shutil
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
DATA = ROOT / "data-test" / "diarization-api"
if DATA.exists():
    shutil.rmtree(DATA)
os.environ["SBOBBINATRICE_DATA"] = str(DATA)
os.environ["SBOBBINATRICE_MODELS"] = str(ROOT / "models")

from fastapi.testclient import TestClient  # noqa: E402

from app import diarization  # noqa: E402
from app.server import create_app  # noqa: E402


def wait_job(c, jid):
    for _ in range(600):
        j = c.get(f"/api/jobs/{jid}").json()
        if j["status"] in ("done", "error", "cancelled"):
            return j
        time.sleep(0.3)
    raise RuntimeError("timeout job")


def main() -> int:
    print("1. assign_speakers: sovrapposizione, riordino per tempo, nessuna sovrapposizione")
    segs = [{"start": 0, "end": 2, "text": "a"}, {"start": 2, "end": 4, "text": "b"},
            {"start": 4, "end": 5, "text": "c"}, {"start": 5, "end": 9, "text": "d"}]
    dia = [{"start": 0, "end": 1.8, "speaker": 7}, {"start": 2, "end": 3.9, "speaker": 2},
           {"start": 4, "end": 4.6, "speaker": 7}, {"start": 5, "end": 8.5, "speaker": 7}]
    new, stats = diarization.assign_speakers(segs, dia)
    assert [x.get("speaker") for x in new] == [0, 1, 0, 0]
    assert stats[0]["label"] == "Interlocutore 1" and stats[0]["seconds"] == 7.0 and stats[0]["segments"] == 3
    assert stats[1]["seconds"] == 2.0
    print("   ok:", stats)
    assert diarization.available(), "modelli diarization non disponibili"
    print("   modelli:", diarization.model_status()["available"])

    print("2. Avvio diarizzazione su estratto di 200 s (3 voci attese)")
    app = create_app()
    c = TestClient(app)
    c.patch("/api/settings", json={"file_model": "base", "audio_enhance": "off", "language": "it"})
    with open(ROOT / "testdata" / "diarization_demo.wav", "rb") as fh:
        r = c.post("/api/files/transcribe", files={"file": ("diarization_demo.wav", fh, "audio/wav")})
    assert r.status_code == 200, r.text[:300]
    j = wait_job(c, r.json()["job_id"])
    assert j["status"] == "done", j
    sid = j["session_id"]
    s = c.get(f"/api/sessions/{sid}").json()
    assert s["diarization_state"]["state"] == "available", s["diarization_state"]
    assert c.get(f"/api/sessions/{sid}/diarization").json()["state"] == "available"

    r = c.post(f"/api/sessions/{sid}/diarize")
    print("   POST /diarize:", r.status_code, r.json())
    assert r.status_code == 200 and r.json()["state"] == "running"
    r2 = c.post(f"/api/sessions/{sid}/diarize")
    assert r2.status_code == 200 and r2.json()["state"] == "running" and r2.json()["progress"] == r.json()["progress"], "seconda POST non riavvia"
    t0 = time.time()
    last = {}
    while time.time() - t0 < 300:
        st = c.get(f"/api/sessions/{sid}/diarization").json()
        last = st
        if st.get("state") in ("done", "error"):
            break
        time.sleep(1.0)
    print("   fine in", round(time.time() - t0, 1), "s | stato:", last.get("state"), "| voci:", last.get("speaker_count"))
    assert last.get("state") == "done", last
    s = c.get(f"/api/sessions/{sid}").json()
    assert s["diarization_state"]["state"] == "done"
    d = s["diarization"]
    print("   diarization:", {k: v for k, v in d.items() if k != "speakers"})
    assert d["done"] is True and d["speaker_count"] >= 2, d
    have = [x.get("speaker") for x in s["segments"]]
    assert any(v is not None for v in have)
    print("   frasi con speaker:", sum(1 for v in have if v is not None), "/", len(have), "| distribuzione:", {i: have.count(i) for i in sorted(set(x for x in have if x is not None))})
    assert f'Interlocutore 1' in c.get(f"/api/sessions/{sid}/export?fmt=txt").text
    assert 'Interlocutore 1' in c.get(f"/api/sessions/{sid}/export?fmt=md").text
    assert 'Interlocutore 1' in c.get(f"/api/sessions/{sid}/export?fmt=html").text
    assert 'speaker' in (c.get(f"/api/sessions/{sid}/context").json())["transcript"]["segments"][0]
    assert c.post(f"/api/sessions/{sid}/diarize").json()["state"] == "done", "dopo done non riavvia"

    print("3. Validazione: sessione inesistente")
    assert c.get("/api/sessions/nope/diarization").status_code == 404
    assert c.post("/api/sessions/nope/diarize").status_code == 404
    print("DIARIZATION API: OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
