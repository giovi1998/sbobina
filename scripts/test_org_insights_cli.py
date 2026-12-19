"""Test v1.2: materie/tag e filtri, Punti chiave, contesto AI e CLI."""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
DATA = ROOT / "data-test" / "v12-api"
if DATA.exists():
    shutil.rmtree(DATA)
os.environ["SBOBBINATRICE_DATA"] = str(DATA)
os.environ["SBOBBINATRICE_MODELS"] = str(ROOT / "models")

from fastapi.testclient import TestClient  # noqa: E402

from app import insights, workspace  # noqa: E402
from app.server import create_app  # noqa: E402
from app.store import SessionStore, new_id, now_iso  # noqa: E402

CLI_ENV = dict(os.environ, PYTHONIOENCODING="utf-8", SBOBBINATRICE_DATA=str(DATA), SBOBBINATRICE_MODELS=str(ROOT / "models"))


def cli(*args: str, expect: int = 0) -> subprocess.CompletedProcess:
    r = subprocess.run([sys.executable, *args], cwd=str(ROOT), env=CLI_ENV, capture_output=True, text=True, encoding="utf-8", errors="replace")
    print("   $", " ".join(args[:4]), "→", r.returncode, "|", (r.stdout or r.stderr or "").strip().splitlines()[0][:150] if (r.stdout or r.stderr) else "")
    assert r.returncode == expect, f"exit {r.returncode} != {expect}: {r.stderr[-500:]}"
    return r


def main() -> int:
    app = create_app()
    c = TestClient(app)
    store = SessionStore()
    sid = new_id()
    segs = [
        {"start": 0.0, "end": 4.0, "text": "Buongiorno a tutti. Oggi parliamo della fotosintesi chlorofilliana."},
        {"start": 4.0, "end": 10.0, "text": "La reazione avviene nei cloroplasti e utilizza anidride carbonica e acqua."},
        {"start": 10.0, "end": 17.0, "text": "Il prodotto principale è il glucosio, mentre l'ossigeno viene rilasciato nell'atmosfera."},
        {"start": 17.0, "end": 25.0, "text": "Ricordate che la fotosintesi si divide in due fasi: la fase luminosa e il ciclo di Calvin."},
        {"start": 25.0, "end": 33.0, "text": "Per l'esame, tenete presente soprattutto il ruolo della clorofilla e la differenza tra le due fasi."},
        {"start": 33.0, "end": 39.0, "text": "Nel ciclo di Calvin le molecole vengono utilizzate per produrre zuccheri."},
    ]
    session = {
        "id": sid, "title": "La fotosintesi clorofilliana", "created_at": now_iso(), "updated_at": now_iso(),
        "duration": 39.0, "language": "it", "language_probability": 0.99, "model": "small",
        "source": {"kind": "file", "name": "lezione_demo.mp3", "ext": "mp3", "size": 1234},
        "status": "done", "segments": segs, "peaks": [0.1] * 1200,
        "word_count": sum(len(s["text"].split()) for s in segs), "transcribe_seconds": 12.3,
        "subject": "", "tags": [],
    }
    store.save(session)
    workspace.ensure_notes(store, session)

    print("1. Materia e tag + filtri + facets")
    r = c.patch(f"/api/sessions/{sid}", json={"subject": "  Biologia  ", "tags": ["Fotosintesi", "#Esame", "fotosintesi", "  ", "Capitolo 3"]})
    print("   patch:", r.status_code, r.json()["session"]["subject"], r.json()["session"]["tags"])
    assert r.status_code == 200
    assert r.json()["session"]["subject"] == "Biologia"
    assert r.json()["session"]["tags"] == ["Fotosintesi", "Esame", "Capitolo 3"]
    s = c.get(f"/api/sessions/{sid}").json()
    assert s["subject"] == "Biologia" and s["tags"] == ["Fotosintesi", "Esame", "Capitolo 3"]
    r = c.get("/api/sessions", params={"subject": "biologia"}).json()
    assert len(r["sessions"]) == 1 and r["sessions"][0]["subject"] == "Biologia"
    assert len(c.get("/api/sessions", params={"tag": "esame"}).json()["sessions"]) == 1
    assert len(c.get("/api/sessions", params={"q": "biologia"}).json()["sessions"]) == 1
    assert c.get("/api/sessions", params={"tag": "nope"}).json()["sessions"] == []
    facets = c.get("/api/sessions").json()["facets"]
    print("   facets:", facets)
    assert facets["subjects"][0] == {"name": "Biologia", "count": 1}
    assert {t["name"] for t in facets["tags"]} == {"Fotosintesi", "Esame", "Capitolo 3"}
    for payload in (
        {"tags": [f"t{i}" for i in range(13)]},
        {"tags": ["x" * 31]},
        {"subject": "x" * 81},
        {"unknown": 1},
        {"tags": "non una lista, ma stringa singola"},  # stringa: UN tag con virgola → valida
    ):
        resp = c.patch(f"/api/sessions/{sid}", json=payload)
        print("   invalid:", str(payload)[:70], "→", resp.status_code)
        if "unknown" in payload:
            assert resp.status_code == 400
        elif "subject" in payload:
            assert resp.status_code == 400
        elif isinstance(payload.get("tags"), list) and len(payload["tags"]) == 13:
            assert resp.status_code == 400
        elif isinstance(payload.get("tags"), list):
            assert resp.status_code == 400
        else:
            assert resp.status_code == 200
    # ripristina i valori giusti dopo il test della stringa
    c.patch(f"/api/sessions/{sid}", json={"subject": "Biologia", "tags": ["Fotosintesi", "Esame", "Capitolo 3"]})
    assert c.patch(f"/api/sessions/{sid}", json={"title": "   "}).status_code == 400
    assert c.patch(f"/api/sessions/{sid}", json={"title": "La fotosintesi"}).status_code == 200

    print("2. Punti chiave (insights)")
    kp = c.get(f"/api/sessions/{sid}/keypoints").json()["keypoints"]
    print("   keypoints:", [(k["index"], k["score"], k["reasons"]) for k in kp])
    idx = [k["index"] for k in kp]
    assert idx == [2, 3, 4], idx
    assert "ricorda" in kp[1]["reasons"]
    assert {"esame", "tenete presente", "soprattutto"} <= set(kp[2]["reasons"])
    assert kp[0]["score"] == 2
    n0 = c.get(f"/api/sessions/{sid}/notes").json()
    print("   notes contiene Punti chiave:", "Punti chiave" in n0["html"], "| h2:", n0["html"].count("<h2>"))
    assert "<h2>Punti chiave</h2>" in n0["html"] and "tenete presente" in n0["html"]

    print("3. Contesto AI + PDF testo e annotazioni")
    new_html = n0["html"].replace("<h2>I miei appunti</h2>", "<p>La clorofilla assorbe la luce.</p><h2>I miei appunti</h2>")
    assert c.put(f"/api/sessions/{sid}/notes", json={"html": new_html, "strokes": []}).status_code == 200
    pdf = ROOT / "testdata" / "slide_di_prova.pdf"
    with open(pdf, "rb") as fh:
        r = c.post(f"/api/sessions/{sid}/pdf", files={"file": ("slide_di_prova.pdf", fh, "application/pdf")})
    assert r.status_code == 200
    assert c.put(f"/api/sessions/{sid}/pdf_notes", json={"pages": {"1": {"strokes": [], "texts": [{"id": "n1", "x": .1, "y": .2, "w": .3, "text": "Ripassare la fase luminosa"}]}}}).status_code == 200
    ctx = c.get(f"/api/sessions/{sid}/context").json()
    print("   context keys:", list(ctx.keys()), "| pdf pages:", len(ctx["pdf"]["pages"]), "| keypoints:", len(ctx["keypoints"]))
    assert ctx["session"]["subject"] == "Biologia" and ctx["session"]["tags"]
    assert "Ricordate che" in ctx["transcript"]["text"]
    assert "La clorofilla assorbe la luce." in ctx["document"]["text"]
    assert len(ctx["pdf"]["pages"]) == 3 and "fotosintesi" in ctx["pdf"]["pages"][0]["text"].lower()
    assert "Ripassare la fase luminosa" in ctx["pdf"]["annotations"]["1"]
    md = c.get(f"/api/sessions/{sid}/context", params={"format": "md"})
    print("   context md:", md.status_code, md.headers.get("content-type"), len(md.text), md.headers.get("content-disposition", "")[:60])
    assert md.status_code == 200 and "text/markdown" in md.headers["content-type"]
    assert "# Contesto Sbobina" in md.text and "## Istruzioni per l'AI" in md.text and "Ripassare la fase luminosa" in md.text
    assert "[00:25]" in md.text or "[00:25]" in md.text
    outline = c.get(f"/api/sessions/{sid}/context", params={"format": "outline"}).text
    assert outline.startswith("# Schema di studio") and "## Scaletta della lezione" in outline and "## Punti chiave" in outline
    print("   outline len:", len(outline))
    assert c.get("/api/sessions/inesistente/keypoints").status_code == 404

    print("4. CLI list / context / schema")
    r = cli("-m", "app.cli", "list", "--json")
    arr = json.loads(r.stdout)
    assert any(x["id"] == sid for x in arr)
    assert any(x["subject"] == "Biologia" for x in arr)
    out_ctx = DATA / "cli_context.md"
    cli("-m", "app.cli", "context", sid, "--format", "md", "--out", str(out_ctx))
    assert out_ctx.exists() and "# Contesto Sbobina" in out_ctx.read_text(encoding="utf-8")
    out_schema = DATA / "cli_schema.md"
    cli("-m", "app.main", "cli", "schema", "--latest", "--out", str(out_schema))
    assert out_schema.exists() and out_schema.read_text(encoding="utf-8").startswith("# Schema di studio")
    j = json.loads(cli("-m", "app.cli", "context", sid, "--format", "json").stdout)
    assert j["session"]["id"] == sid and j["keypoints"]

    print("5. CLI transcribe (con PDF, materia, tag e contesto)")
    result_file = DATA / "cli_transcribe.json"
    ctx_file = DATA / "cli_transcribe_context.md"
    settings_before = c.get("/api/settings").json()["settings"]
    r = cli(
        "-m", "app.cli", "transcribe", str(ROOT / "testdata" / "formats" / "short2s.wav"),
        "--pdf", str(pdf), "--model", "base", "--language", "it",
        "--title", "Lezione da CLI", "--subject", "Chimica", "--tags", "reazione, laboratorio",
        "--out", str(result_file), "--context-out", str(ctx_file), "--quiet",
    )
    result = json.loads(result_file.read_text(encoding="utf-8"))
    print("   result:", json.dumps(result, ensure_ascii=False)[:220])
    assert result["subject"] == "Chimica" and "laboratorio" in result["tags"]
    assert result["segments"] >= 1
    assert ctx_file.exists() and "## Istruzioni per l'AI" in ctx_file.read_text(encoding="utf-8")
    newsid = result["session_id"]
    ns = c.get(f"/api/sessions/{newsid}").json()
    assert ns["pdf"]["pages"] == 3 and ns["subject"] == "Chimica"
    sett = c.get("/api/settings").json()["settings"]
    print("   impostazioni ripristinate:", sett["file_model"], sett["language"])
    assert sett["file_model"] == settings_before["file_model"]
    assert sett["language"] == settings_before["language"]
    print("ORG/INSIGHTS/CLI: OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
