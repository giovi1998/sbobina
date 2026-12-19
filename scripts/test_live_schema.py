"""Test v1.13: schema vivo — titoli, definizioni e crescita durante il live."""
from __future__ import annotations

import os
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
DATA = ROOT / "data-test" / "live-schema-api"
if DATA.exists():
    shutil.rmtree(DATA)
os.environ["SBOBBINATRICE_DATA"] = str(DATA)
os.environ["SBOBBINATRICE_MODELS"] = str(ROOT / "models")

from fastapi.testclient import TestClient  # noqa: E402

from app import live, live_schema  # noqa: E402
from app.server import create_app  # noqa: E402


def seg(start, end, text):
    return {"start": start, "end": end, "text": text, "words": []}


def main() -> int:
    print("1. Transcript vuoto / troppo corto → nessun contenuto")
    r = live_schema.build_live_schema([])
    assert r["topics"] == [] and r["definitions"] == [] and r["has_content"] is False
    assert live_schema.build_live_schema([seg(0, 1, "Buongiorno a tutti.")])["has_content"] is False

    print("2. Primo tratto: un titolo e una definizione")
    first = [seg(1, 3, "Oggi parliamo della fotosintesi."),
             seg(4, 8, "La fotosintesi è il processo con cui le piante trasformano la luce in energia chimica."),
             seg(9, 10, "La clorofilla è il pigmento che assorbe la luce rossa e blu.")]
    r1 = live_schema.build_live_schema(first)
    print("   ", r1["topics"], [(x["term"], x["definition"][:30]) for x in r1["definitions"]])
    assert [x["text"] for x in r1["topics"]] == ["Fotosintesi"]
    assert len(r1["definitions"]) == 2
    assert [x["term"] for x in r1["definitions"]] == ["La fotosintesi", "La clorofilla"]
    assert "processo" in r1["definitions"][0]["definition"]
    assert r1["definitions"][0]["timestamp"] == "00:04"
    assert r1["topics"][0]["timestamp"] == "00:01"

    print("3. Il testo cresce: nuovi titoli e definizioni si aggiungono")
    second = first + [seg(11, 12, "Primo punto: la fase luminosa."),
                      seg(13, 15, "La clorofilla è il pigmento verde che cattura la luce."),
                      seg(16, 18, "Il ciclo di Calvin è il processo che fissa l’anidride carbonica.")]
    r2 = live_schema.build_live_schema(second)
    print("   titoli:", [x["text"] for x in r2["topics"]])
    print("   termini:", [x["term"] for x in r2["definitions"]])
    assert [x["text"] for x in r2["topics"]] == ["Fotosintesi", "Fase luminosa"]
    assert [x["term"] for x in r2["definitions"]] == ["La fotosintesi", "La clorofilla", "Il ciclo di Calvin"]
    assert r2["counts"]["topics"] == 2 and r2["counts"]["definitions"] == 3

    print("4. Anteprima interim: contribuisce senza duplicare; parole contate")
    r3 = live_schema.build_live_schema(second, "Secondo punto: il ciclo di Calvin")
    print("   con interim:", [x["text"] for x in r3["topics"]])
    assert "Ciclo di Calvin" in [x["text"] for x in r3["topics"]]
    assert r3["counts"]["words"] == sum(len(x["text"].split()) for x in second)
    dup = live_schema.build_live_schema(second + second)
    assert [x["text"] for x in dup["topics"]] == [x["text"] for x in r2["topics"]]
    assert len(dup["definitions"]) == 3
    # «Questa è ...» non diventa una finta definizione
    noise = live_schema.build_live_schema([seg(0, 1, "Questa è una lezione registrata dal vivo.")])
    assert noise["definitions"] == []
    # la forma senza «oggi» e il live demo
    demo = live_schema.build_live_schema([seg(0, 2, "Parliamo di come funziona la memoria."),
                                          seg(2, 4, "La memoria a breve termine conserva poche informazioni.")])
    assert any("memoria" in x["text"].lower() for x in demo["topics"])

    print("5. Endpoint /api/live/{id}/schema")
    app = create_app()
    c = TestClient(app)
    assert c.get("/api/live/nope/schema").status_code == 404
    rec = live.LiveRecording(rec_id="live-schema-test", title="Schema in diretta", model="base", language="it",
                             prompt="", interim_enabled=True, device=None, created_at="2026-12-19T10:00:00+01:00",
                             wav_path="")
    rec.status = "recording"
    rec.segments = second
    rec.interim_text = "Secondo punto: il ciclo di Calvin"
    app.state.live._all[rec.id] = rec
    r = c.get("/api/live/live-schema-test/schema")
    assert r.status_code == 200, r.text[:300]
    body = r.json()["schema"]
    assert body["counts"]["definitions"] == 3
    assert "Ciclo di Calvin" in [x["text"] for x in body["topics"]]
    late = seg(20, 22, "Terzo punto: la fotosintesi e i suoi fattori.")
    rec.segments = second + [late]
    rec.interim_text = ""
    r4 = c.get("/api/live/live-schema-test/schema").json()["schema"]
    assert "Fotosintesi e i suoi fattori" in [x["text"] for x in r4["topics"]]
    print("LIVE SCHEMA API: OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
