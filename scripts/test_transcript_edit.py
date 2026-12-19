"""Test v1.4: modifica diretta della Trascrizione con salvataggio e tempi parole."""
from __future__ import annotations

import os
import re
import shutil
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
DATA = ROOT / "data-test" / "transcript-edit"
if DATA.exists():
    shutil.rmtree(DATA)
os.environ["SBOBBINATRICE_DATA"] = str(DATA)
os.environ["SBOBBINATRICE_MODELS"] = str(ROOT / "models")

from fastapi.testclient import TestClient  # noqa: E402

from app.server import create_app  # noqa: E402
from app.transcriber import words_for_edited_text  # noqa: E402


def wait_done(c, jid):
    t0 = time.time()
    while True:
        j = c.get(f"/api/jobs/{jid}").json()
        if j["status"] in ("done", "error", "cancelled"):
            return j
        if time.time() - t0 > 180:
            raise RuntimeError("timeout")
        time.sleep(0.3)


def main() -> int:
    print("1. words_for_edited_text (stesso numero di parole → tempi originali)")
    old = [
        {"start": 1.0, "end": 1.5, "text": " Buongiorno", "probability": 0.9},
        {"start": 1.5, "end": 2.0, "text": " a", "probability": 0.8},
        {"start": 2.0, "end": 2.5, "text": " tutti.", "probability": 0.7},
    ]
    same = words_for_edited_text("Buongiorno ai tutti!", 1.0, 2.5, old)
    assert [w["text"] for w in same] == ["Buongiorno", " ai", " tutti!"]
    assert [w["start"] for w in same] == [1.0, 1.5, 2.0]
    more = words_for_edited_text("Uno due tre quattro cinque", 10.0, 20.0, old)
    assert len(more) == 5 and more[0]["start"] == 10.0 and more[-1]["end"] == 20.0
    assert all(more[i]["end"] <= more[i + 1]["start"] + 0.011 for i in range(4))
    print("   ok:", [w["text"] for w in more], "|", [w["start"] for w in more])

    app = create_app()
    c = TestClient(app)
    c.patch("/api/settings", json={"file_model": "base", "audio_enhance": "off", "language": "it"})
    with open(ROOT / "testdata" / "formats" / "short2s.wav", "rb") as fh:
        r = c.post("/api/files/transcribe", files={"file": ("edit.wav", fh, "audio/wav")})
    assert r.status_code == 200
    j = wait_done(c, r.json()["job_id"])
    assert j["status"] == "done", j
    sid = j["session_id"]
    s = c.get(f"/api/sessions/{sid}").json()
    seg = s["segments"][0]
    old_text = seg["text"]
    print("2. Sessione:", repr(old_text), "| words", len(seg["words"]), "| word_count", s["word_count"])
    assert old_text and seg["words"]

    print("3. PUT /transcript: correzione con più parole → parole ritimbrate nella frase")
    new_text = "Buongiorno a tutti, ragazzi! Questa è la prova corretta."
    r = c.put(f"/api/sessions/{sid}/transcript", json={"segments": [{"index": 0, "text": new_text}]})
    print("   status", r.status_code, "changed", r.json().get("changed"))
    assert r.status_code == 200 and r.json()["changed"] == 1
    s2 = r.json()["session"]
    seg2 = s2["segments"][0]
    assert seg2["text"] == new_text and seg2["edited"] is True
    toks = re.findall(r"\S+", new_text)
    assert len(seg2["words"]) == len(toks)
    assert seg2["words"][0]["start"] >= seg["start"] and seg2["words"][-1]["end"] <= seg["end"] + 0.011
    assert all(seg2["words"][i]["end"] <= seg2["words"][i + 1]["start"] + 0.011 for i in range(len(toks) - 1))
    assert s2["word_count"] == sum(len(x.get("words") or []) for x in s2["segments"])
    assert s2.get("transcript_edited_at")
    print("   parole:", [w["text"] for w in seg2["words"]], "| word_count", s2["word_count"])
    s3 = c.get(f"/api/sessions/{sid}").json()
    assert s3["segments"][0]["text"] == new_text

    print("4. Validazioni: vuoto, indice errato, payload errato")
    assert c.put(f"/api/sessions/{sid}/transcript", json={"segments": [{"index": 0, "text": "   "}]}).status_code == 400
    assert c.put(f"/api/sessions/{sid}/transcript", json={"segments": [{"index": 999, "text": "x"}]}).status_code == 400
    assert c.put(f"/api/sessions/{sid}/transcript", json={"segments": "no"}).status_code == 400
    assert c.put(f"/api/sessions/{sid}/transcript", json={"segments": [{"index": 0, "text": new_text}]}).json()["changed"] == 0

    print("5. Keypoints/context funzionano ancora dopo la correzione")
    assert c.get(f"/api/sessions/{sid}/keypoints").status_code == 200
    ctx = c.get(f"/api/sessions/{sid}/context").json()
    assert new_text in ctx["transcript"]["text"]
    print("TRANSCRIPT EDIT: OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
