"""Test v1.18: pacchetto di studio condiviso offline (export/import)."""
from __future__ import annotations

import io
import json
import os
import shutil
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
DATA = ROOT / "data-test" / "share-pack-api"
if DATA.exists():
    shutil.rmtree(DATA)
os.environ["SBOBBINATRICE_DATA"] = str(DATA)
os.environ["SBOBBINATRICE_MODELS"] = str(ROOT / "models")

from fastapi.testclient import TestClient  # noqa: E402

from app import schemas  # noqa: E402
from app.server import create_app  # noqa: E402
from app.store import now_iso  # noqa: E402

SID = "dddd1234-dddd-4ddd-8ddd-ddddddddddd4"
NOTE_HTML = "<h1>Appunti condivisi</h1><p>Questa è la nota del gruppo.</p>"


def rezip(data: bytes, remove: set[str] | None = None, replace: dict[str, bytes] | None = None, add: dict[str, bytes] | None = None) -> bytes:
    remove = remove or set()
    replace = replace or {}
    add = add or {}
    out = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(data)) as zin, zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as zout:
        for item in zin.infolist():
            if item.filename in remove:
                continue
            zout.writestr(item.filename, replace.get(item.filename, zin.read(item.filename)))
        for name, val in add.items():
            zout.writestr(name, val)
    return out.getvalue()


def main() -> int:
    app = create_app()
    c = TestClient(app)
    store = app.state.store
    session = {
        "id": SID, "title": "La fotosintesi — lezione condivisa", "created_at": "2026-12-19T10:00:00+01:00",
        "duration": 12, "language": "it", "language_probability": 0.99, "model": "base",
        "status": "done", "word_count": 25, "subject": "Biologia", "tags": ["fotosintesi", "gruppo"],
        "segments": [
            {"start": 0, "end": 4, "text": "La fotosintesi avviene nei cloroplasti.", "words": []},
            {"start": 4, "end": 9, "text": "La clorofilla assorbe la luce rossa e blu.", "words": []},
            {"start": 9, "end": 12, "text": "Il ciclo di Calvin produce zuccheri.", "words": []},
        ],
        "study_questions": [{"text": "Che cos’è la fotosintesi?", "seg": 0, "kind_label": "Definizione"}],
        "self_explanation": {"text": "Ho capito che la fotosintesi usa la luce.", "word_count": 7, "created_at": now_iso(), "updated_at": now_iso()},
        "unclear_points": [{"id": "u-share", "seg": 2, "start": 9, "end": 12, "text": "Il ciclo di Calvin produce zuccheri.", "note": "Quali zuccheri?", "resolved": False, "created_at": now_iso()}],
        "pdf": {"name": "slide.pdf", "pages": 3, "size": (ROOT / "testdata" / "slide_di_prova.pdf").stat().st_size, "added_at": now_iso()},
    }
    store.save(session)
    sdir = store.session_dir(SID)
    shutil.copyfile(ROOT / "testdata" / "formats" / "short2s.wav", store.audio_path(SID))
    shutil.copyfile(ROOT / "testdata" / "slide_di_prova.pdf", sdir / "source.pdf")
    (sdir / "notes.json").write_text(json.dumps({"version": 1, "html": NOTE_HTML, "strokes": [], "updated_at": now_iso()}), encoding="utf-8")
    schemas.save(store, SID, {"w": 1000, "h": 600, "title": "Schema condiviso", "nodes": [{"x": 40, "y": 40, "w": 200, "h": 60, "title": "Cuore"}], "edges": [], "texts": [], "ops": []})

    print("1. Export pacchetto ZIP")
    r = c.get(f"/api/sessions/{SID}/share")
    assert r.status_code == 200, r.text[:300]
    assert r.headers.get("content-type") == "application/zip"
    assert "attachment" in r.headers.get("content-disposition", "")
    pack = r.content
    assert len(pack) > 1000
    with zipfile.ZipFile(io.BytesIO(pack)) as z:
        names = set(z.namelist())
        print("   file:", sorted(names))
        for need in ("manifest.json", "session.json", "audio.wav", "notes.json", "schema.json", "source.pdf", "LEGGIMI.txt"):
            assert need in names, need
        manifest = json.loads(z.read("manifest.json"))
        sent = json.loads(z.read("session.json"))
        assert manifest["format"] == "sbobina-share" and manifest["version"] == 1
        assert manifest["original_id"] == SID and manifest["has_audio"] is True
        assert "id" not in sent and "status" not in sent
        assert sent["study_questions"][0]["text"] == "Che cos’è la fotosintesi?"
        assert sent["unclear_points"][0]["note"] == "Quali zuccheri?"
        assert z.read("audio.wav") == (ROOT / "testdata" / "formats" / "short2s.wav").read_bytes()

    print("2. Import crea una nuova sessione, non sovrascrive")
    r = c.post("/api/share/import", files={"file": ("fotosintesi.sbobina.zip", pack, "application/zip")})
    assert r.status_code == 200, r.text[:400]
    res = r.json()
    print("   import:", res)
    new = res["session_id"]
    assert new != SID and res["title"].startswith("La fotosintesi")
    assert len(c.get("/api/sessions").json()["sessions"]) == 2
    imp = c.get(f"/api/sessions/{new}").json()
    assert imp["title"] == session["title"] and imp["subject"] == "Biologia" and imp["tags"] == ["fotosintesi", "gruppo"]
    assert len(imp["segments"]) == 3 and imp["segments"][2]["text"].endswith("zuccheri.")
    assert imp["study_questions"] == session["study_questions"]
    assert imp["self_explanation"]["text"] == session["self_explanation"]["text"]
    assert imp["unclear_points"][0]["note"] == "Quali zuccheri?"
    assert imp["source"]["kind"] == "shared" and imp["shared_from"]["title"]
    assert store.audio_path(new).read_bytes() == (ROOT / "testdata" / "formats" / "short2s.wav").read_bytes()
    assert (store.session_dir(new) / "source.pdf").exists()
    assert c.get(f"/api/sessions/{new}/notes").json()["html"] == NOTE_HTML
    assert c.get(f"/api/sessions/{new}/schema").json()["schema"]["title"] == "Schema condiviso"
    original = c.get(f"/api/sessions/{SID}").json()
    assert original["id"] == SID and original["title"] == session["title"]

    print("3. Stesso pacchetto importato due volte → id diverso, nessun conflitto")
    r2 = c.post("/api/share/import", files={"file": ("copia.zip", pack, "application/zip")})
    assert r2.status_code == 200 and r2.json()["session_id"] != new
    assert len(c.get("/api/sessions").json()["sessions"]) == 3

    print("4. File non validi e pacchetti incompleti")
    bad = c.post("/api/share/import", files={"file": ("not.txt", b"not a zip", "text/plain")})
    assert bad.status_code == 400
    noaudio = c.post("/api/share/import", files={"file": ("noaudio.zip", rezip(pack, remove={"audio.wav"}), "application/zip")})
    assert noaudio.status_code == 400 and "audio" in noaudio.json()["detail"].lower()
    badman = rezip(pack, replace={"manifest.json": b'{"format":"other","version":1}'})
    assert c.post("/api/share/import", files={"file": ("bad.zip", badman, "application/zip")}).status_code == 400
    noseg = rezip(pack, replace={"session.json": b'{"title":"vuota","segments":[]}'})
    assert c.post("/api/share/import", files={"file": ("noseg.zip", noseg, "application/zip")}).status_code == 400

    print("5. Voci estranee nel ZIP non vengono estratte fuori dalla sessione")
    evil = ROOT / "data-test" / "evil.txt"
    evil.unlink(missing_ok=True)
    poison = rezip(pack, add={"../evil.txt": b"male"})
    r = c.post("/api/share/import", files={"file": ("poison.zip", poison, "application/zip")})
    assert r.status_code == 200
    assert not evil.exists() and not (DATA / "evil.txt").exists()
    print("SHARE PACK API: OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
