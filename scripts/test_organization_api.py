"""Test v1.9: organizzazione libreria — colori, stato, gruppi, nomi/colori interlocutori."""
from __future__ import annotations

import json
import os
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
DATA = ROOT / "data-test" / "organization-api"
if DATA.exists():
    shutil.rmtree(DATA)
os.environ["SBOBBINATRICE_DATA"] = str(DATA)
os.environ["SBOBBINATRICE_MODELS"] = str(ROOT / "models")

from fastapi.testclient import TestClient  # noqa: E402

from app.server import create_app  # noqa: E402

SID = "33333333-3333-4333-8333-333333333333"
SID2 = "44444444-4444-4444-8444-444444444444"


def seed(store):
    base = {
        "duration": 4.0, "language": "it", "language_probability": 0.99, "model": "base",
        "source": {"kind": "file", "name": "prova.wav"}, "word_count": 6,
    }
    store.save({**base, "id": SID, "title": "Lezione A", "created_at": "2026-12-19T09:00:00+01:00",
                "subject": "Cardiologia", "tags": ["cuore"], "segments": [
                    {"start": 0, "end": 2, "text": "Buongiorno a tutti.", "speaker": 0},
                    {"start": 2, "end": 4, "text": "Professoressa, una domanda?", "speaker": 1},
                ], "diarization": {"done": True, "speaker_count": 2}})
    store.save({**base, "id": SID2, "title": "Lezione B", "created_at": "2026-12-18T09:00:00+01:00",
                "subject": "Storia", "tags": ["storia"], "segments": [{"start": 0, "end": 3, "text": "Seconda lezione.", "speaker": 0}]})


def main() -> int:
    app = create_app()
    c = TestClient(app)
    store = app.state.store
    seed(store)

    print("1. Default e nuovo modello dati nel riepilogo")
    lst = c.get("/api/sessions").json()
    a = next(s for s in lst["sessions"] if s["id"] == SID)
    assert a["listen_status"] == "to_listen" and a["color"] == "" and a["group_ids"] == []
    assert lst["groups"] == [] and a["subject"] == "Cardiologia"

    print("2. CRUD gruppi")
    r = c.post("/api/groups", json={"name": "Gruppo Cuore", "color": "#3f7d63"})
    assert r.status_code == 200, r.text
    gid = r.json()["group"]["id"]
    assert gid.startswith("g-") and r.json()["group"]["name"] == "Gruppo Cuore"
    assert c.post("/api/groups", json={"name": "gruppo cuore"}).status_code == 400
    assert c.post("/api/groups", json={"name": "  "}).status_code == 400
    assert c.post("/api/groups", json={"name": "X", "color": "red"}).status_code == 400
    r = c.patch("/api/groups/" + gid, json={"name": "Cuore e circolazione", "color": "#123abc"})
    assert r.status_code == 200 and r.json()["group"]["name"] == "Cuore e circolazione"
    assert c.patch("/api/groups/g-0000000000", json={"name": "Nope"}).status_code == 404

    print("3. Patch sessione: colore, stato, gruppo, materia/tag, interlocutori")
    r = c.patch("/api/sessions/" + SID, json={
        "color": "#4B6CB7", "listen_status": "listened", "group_ids": [gid],
        "subject": "Cardiologia", "tags": ["cuore", "esame"],
        "speaker_names": {"0": "Docente", "1": "Studenti"},
        "speaker_colors": {"0": "#a95b8b", "1": "#3d8b9d"},
    })
    assert r.status_code == 200, r.text[:300]
    sess = r.json()["session"]
    assert sess["color"] == "#4b6cb7" and sess["listen_status"] == "listened"
    assert sess["group_ids"] == [gid]
    assert sess["speaker_names"] == {"0": "Docente", "1": "Studenti"}
    assert sess["speaker_colors"] == {"0": "#a95b8b", "1": "#3d8b9d"}
    assert r.json()["summary"]["color"] == "#4b6cb7" and r.json()["summary"]["listen_status"] == "listened"
    assert c.get("/api/groups").json()["groups"][0]["count"] == 1

    print("4. Filtri stato / gruppo / tag")
    assert len(c.get("/api/sessions?status=listened").json()["sessions"]) == 1
    assert len(c.get("/api/sessions?status=to_listen").json()["sessions"]) == 1
    assert len(c.get("/api/sessions?group=" + gid).json()["sessions"]) == 1
    assert len(c.get("/api/sessions?group=none").json()["sessions"]) == 1
    assert c.get("/api/sessions?group=" + gid).json()["sessions"][0]["id"] == SID
    assert c.get("/api/sessions?status=listened&group=none").json()["sessions"] == []

    print("5. Export con nomi interlocutori e JSON organizzazione")
    txt = c.get("/api/sessions/" + SID + "/export?fmt=txt").text
    assert "Docente: Buongiorno a tutti." in txt and "Studenti: Professoressa, una domanda?" in txt
    md = c.get("/api/sessions/" + SID + "/export?fmt=md").text
    assert "**Docente:** Buongiorno" in md
    assert c.get("/api/sessions/" + SID + "/diarization").json()["state"] == "done"

    print("6. Validazione e sicurezza")
    assert c.patch("/api/sessions/" + SID, json={"group_ids": ["g-0000000000"]}).status_code == 400
    assert c.patch("/api/sessions/" + SID, json={"color": "rosso"}).status_code == 400
    assert c.patch("/api/sessions/" + SID, json={"listen_status": "altro"}).status_code == 400
    assert c.patch("/api/sessions/" + SID, json={"speaker_names": {"x": "Docente"}}).status_code == 400
    assert c.patch("/api/sessions/" + SID, json={"speaker_colors": {"0": "#12"}}).status_code == 400
    assert c.patch("/api/sessions/" + SID, json={"speaker_names": {"0": "x" * 51}}).status_code == 400
    # svuotare i campi è permesso
    r = c.patch("/api/sessions/" + SID, json={"color": "", "speaker_names": {}, "speaker_colors": {}})
    assert r.status_code == 200 and r.json()["session"]["color"] == "" and r.json()["session"]["speaker_names"] == {}

    print("7. Eliminazione gruppo: le sbobine restano e perdono il gruppo")
    assert c.delete("/api/groups/" + gid).status_code == 200
    assert c.get("/api/groups").json()["groups"] == []
    sess = c.get("/api/sessions/" + SID).json()
    assert sess["group_ids"] == [] and sess["title"] == "Lezione A"
    assert c.delete("/api/groups/" + gid).status_code == 404
    print("ORGANIZATION API: OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
