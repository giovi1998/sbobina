"""Test v1.9: confronto automatico locale per qualsiasi sbobina con PDF allegato."""
from __future__ import annotations

import json
import os
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
DATA = ROOT / "data-test" / "comparison-auto"
if DATA.exists():
    shutil.rmtree(DATA)
os.environ["SBOBBINATRICE_DATA"] = str(DATA)
os.environ["SBOBBINATRICE_MODELS"] = str(ROOT / "models")

from fastapi.testclient import TestClient  # noqa: E402

from app.server import create_app  # noqa: E402

SID = "55555555-5555-4555-8555-555555555555"
SID_NO_PDF = "66666666-6666-4666-8666-666666666666"


def seed(store):
    store.save({
        "id": SID, "title": "Prova confronto automatico", "created_at": "2026-12-19T10:00:00+01:00",
        "duration": 17, "language": "it", "model": "base", "word_count": 40, "segments": [
            {"start": 0, "end": 3, "text": "La fotosintesi clorofilliana trasforma la luce solare in energia chimica.", "words": []},
            {"start": 3, "end": 6, "text": "La fase luminosa dipende dalla luce e produce ATP e NADPH.", "words": []},
            {"start": 6, "end": 9, "text": "Oggi parleremo anche del colore delle foglie in autunno, un argomento che non sta nelle slide.", "words": []},
        ],
    })
    store.save({"id": SID_NO_PDF, "title": "Senza PDF", "created_at": "2026-12-18T10:00:00+01:00",
                "duration": 2, "language": "it", "model": "base", "word_count": 3,
                "segments": [{"start": 0, "end": 2, "text": "Nessun PDF allegato qui.", "words": []}]})


def main() -> int:
    app = create_app()
    c = TestClient(app)
    store = app.state.store
    seed(store)

    print("1. Senza PDF → errore chiaro")
    r = c.post(f"/api/sessions/{SID}/comparison/generate")
    print("   ", r.status_code, r.json())
    assert r.status_code == 400 and "PDF" in r.json()["detail"]
    assert c.get(f"/api/sessions/{SID}/comparison").json()["comparison"] is None
    assert c.get(f"/api/sessions/{SID}/comparison/generate").status_code == 405

    print("2. Allega slide e genera confronto automatico")
    with open(ROOT / "testdata" / "slide_di_prova.pdf", "rb") as fh:
        r = c.post(f"/api/sessions/{SID}/pdf", files={"file": ("slide_di_prova.pdf", fh, "application/pdf")})
    assert r.status_code == 200, r.text[:300]
    r = c.post(f"/api/sessions/{SID}/comparison/generate")
    print("   generato:", r.status_code)
    assert r.status_code == 200, r.text[:400]
    cmp = r.json()["comparison"]
    assert cmp and cmp["meta"]["automatico"] is True
    print("   counts:", {k: len(cmp[k]) for k in ("aggiunte_audio", "differenze", "solo_dispense", "conferme")})
    assert len(cmp["conferme"]) >= 2, cmp["conferme"]
    assert len(cmp["solo_dispense"]) >= 1, "con trascrizione parziale devono restare argomenti solo nella dispensa"
    assert len(cmp["aggiunte_audio"]) >= 1, "la frase fuori dispensa deve emergere come aggiunta dall’audio"
    assert any("foglie" in x["dettaglio"] for x in cmp["aggiunte_audio"])
    # dedupe: le pagine di prova ripetono lo stesso contenuto
    titles = [x["titolo"] for x in cmp["conferme"]]
    assert len(titles) == len(set(titles)), "conferme duplicate da pagine ripetute"
    assert all(x.get("timestamp") for x in cmp["conferme"])
    assert all(x.get("pagina_dispensa") for x in cmp["conferme"])
    assert c.get(f"/api/sessions/{SID}").json()["has_comparison"] is True

    print("3. File del confronto automatico")
    files = cmp["files"]
    keys = [f["key"] for f in files]
    print("   chiavi:", keys)
    assert {"report_html", "report_md", "data_json", "dispensa_originale", "dispensa_txt", "trascrizione_txt"} <= set(keys)
    assert all(f.get("key") and f.get("filename") for f in files)
    h = c.get(f"/api/sessions/{SID}/comparison/file/report_html?inline=1")
    assert h.status_code == 200 and "Confronto automatico" in h.text and "foglie" in h.text
    m = c.get(f"/api/sessions/{SID}/comparison/file/report_md")
    assert m.status_code == 200 and "Aggiunte dall'audio" in m.text
    assert c.get(f"/api/sessions/{SID}/comparison/file/data_json").status_code == 200
    orig = c.get(f"/api/sessions/{SID}/comparison/file/dispensa_originale")
    assert orig.status_code == 200 and orig.content[:4] == b"%PDF"
    assert len(c.get(f"/api/sessions/{SID}/comparison/file/dispensa_txt").text) > 100
    # l'anteprima usa la dispensa originale, NON un file annotato inesistente
    assert not any(f["key"] == "dispensa_annotata" for f in files)
    assert "dispensa_originale" in c.get(f"/api/sessions/{SID}/comparison").json()["comparison"]["files"][3]["key"]

    print("4. Rigenerare un confronto automatico è permesso; un confronto manuale no")
    r = c.post(f"/api/sessions/{SID}/comparison/generate")
    assert r.status_code == 200
    data = json.loads((store.session_dir(SID) / "confronto" / "confronto_dati.json").read_text(encoding="utf-8"))
    assert data["meta"]["automatico"] is True
    data["meta"]["automatico"] = False
    (store.session_dir(SID) / "confronto" / "confronto_dati.json").write_text(json.dumps(data), encoding="utf-8")
    r = c.post(f"/api/sessions/{SID}/comparison/generate")
    print("   manuale:", r.status_code, r.json())
    assert r.status_code == 409

    print("5. La sessione senza PDF non è stata toccata")
    assert c.get(f"/api/sessions/{SID_NO_PDF}/comparison").json()["comparison"] is None
    print("COMPARISON AUTO API: OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
