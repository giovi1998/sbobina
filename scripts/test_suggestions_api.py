"""Test v1.9: domande suggerite locali (regole + differenze del confronto)."""
from __future__ import annotations

import json
import os
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
DATA = ROOT / "data-test" / "suggestions-api"
if DATA.exists():
    shutil.rmtree(DATA)
os.environ["SBOBBINATRICE_DATA"] = str(DATA)
os.environ["SBOBBINATRICE_MODELS"] = str(ROOT / "models")

from fastapi.testclient import TestClient  # noqa: E402

from app import suggestions  # noqa: E402
from app.server import create_app  # noqa: E402

SID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
SID_EMPTY = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"


def seed(store):
    store.save({
        "id": SID, "title": "Lezione con spunti", "created_at": "2026-12-19T10:00:00+01:00",
        "duration": 18, "language": "it", "model": "base", "word_count": 40, "segments": [
            {"start": 0, "end": 3, "text": "La fotosintesi avviene nei cloroplasti.", "words": []},
            {"start": 3, "end": 6, "text": "La fotosintesi avviene sempre nelle piante verdi e in tutti gli organismi autotrofi.", "words": []},
            {"start": 6, "end": 9, "text": "La fase luminosa produce 30 molecole di ATP in 20 secondi.", "words": []},
            {"start": 9, "end": 12, "text": "La fotor espirazione si definisce un processo inverso alla fotosintesi.", "words": []},
            {"start": 12, "end": 15, "text": "La differenza tra fase luminosa e ciclo di Calvin è fondamentale.", "words": []},
            {"start": 15, "end": 18, "text": "Per esempio la clorofilla assorbe la luce.", "words": []},
        ],
    })
    store.save({"id": SID_EMPTY, "title": "Senza spunti", "created_at": "2026-12-18T10:00:00+01:00",
                "duration": 2, "language": "it", "model": "base", "word_count": 3,
                "segments": [{"start": 0, "end": 2, "text": "Buongiorno a tutti.", "words": []}]})


def main() -> int:
    app = create_app()
    c = TestClient(app)
    store = app.state.store
    seed(store)

    print("1. Domande suggerite API")
    r = c.get(f"/api/sessions/{SID}/suggestions")
    assert r.status_code == 200, r.text
    items = r.json()["suggestions"]
    print("  ", [(x["kind"], x["timestamp"], x["seg"]) for x in items])
    kinds = {x["kind"] for x in items}
    assert {"numero", "universale", "definizione", "confronto", "esempio"} <= kinds, kinds
    assert len(items) <= 6
    assert all(x["kind_label"] and x["text"] and x["quote"] for x in items)
    assert all(isinstance(x["seg"], int) and x["start"] >= 0 for x in items)
    # rispettano il limite e non sono vuote
    small = c.get(f"/api/sessions/{SID}/suggestions?limit=2").json()["suggestions"]
    assert len(small) == 2 and all(x["text"] for x in small)
    assert c.get(f"/api/sessions/{SID}/suggestions?limit=99").status_code == 422
    assert c.get(f"/api/sessions/{SID_EMPTY}/suggestions").json()["suggestions"] == []
    assert c.get("/api/sessions/nope/suggestions").status_code == 404

    print("2. Contraddizione dal confronto automatico")
    cdir = store.session_dir(SID) / "confronto"
    cdir.mkdir(exist_ok=True)
    (cdir / "confronto_dati.json").write_text(json.dumps({"meta": {"automatico": True}, "differenze": [{
        "audio": "30 atti al minuto", "dispensa": "60 atti al minuto", "timestamp": "00:06", "pagina_dispensa": 2,
    }]}), encoding="utf-8")
    items2 = c.get(f"/api/sessions/{SID}/suggestions").json()["suggestions"]
    print("  ", [x["kind"] for x in items2])
    assert any(x["kind"] == "contraddizione" and "versione corretta" in x["text"] for x in items2)
    assert len(items2) <= 6
    # il segnale di contraddizione è agganciato al segmento 2 (00:06)
    con = next(x for x in items2 if x["kind"] == "contraddizione")
    assert con["seg"] == 2 and con["timestamp"] == "00:06"

    print("3. Salvataggio di un suggerimento tra i punti «?»")
    pick = next(x for x in items2 if x["kind"] == "numero")
    r = c.post(f"/api/sessions/{SID}/unclear", json={"segment": pick["seg"], "note": pick["text"]})
    assert r.status_code == 200
    assert r.json()["point"]["note"] == pick["text"]
    assert r.json()["point"]["seg"] == pick["seg"]

    print("4. Unità pure: frase già interrogativa non genera spunti")
    s = {"segments": [{"start": 0, "end": 4, "text": "Perché la fotosintesi usa sempre la luce?", "words": []}]}
    assert suggestions.suggest(s) == []
    print("SUGGESTIONS API: OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
