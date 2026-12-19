"""Test v1.2 del pacchetto: endpoint contesto/keypoints e CLI dentro Sbobina.exe."""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import time
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parent.parent
EXE = Path(os.environ.get("SBOBBINA_EXE") or (ROOT / "dist" / "Sbobina" / "Sbobina.exe"))
DATA = ROOT / "data-test" / "exe-v12"
PORT = 8776
BASE = f"http://127.0.0.1:{PORT}"


def env_for_cli() -> dict:
    env = os.environ.copy()
    env["SBOBBINATRICE_DATA"] = str(DATA)
    env["PYTHONIOENCODING"] = "utf-8"
    for k in ("SBOBBINATRICE_MODELS", "SBOBBINATRICE_TEST_STREAM_WAV", "SBOBBINATRICE_TEST_STREAM_SPEED"):
        env.pop(k, None)
    return env


def main() -> int:
    if DATA.exists():
        shutil.rmtree(DATA)
    env = env_for_cli()
    p = subprocess.Popen([str(EXE), "--no-window", "--port", str(PORT)], cwd=str(ROOT), env=env,
                         stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print("exe pid", p.pid)
    try:
        c = httpx.Client(base_url=BASE, timeout=120)
        for _ in range(100):
            try:
                if c.get("/api/health").status_code == 200:
                    break
            except Exception:
                pass
            time.sleep(0.4)
        h = c.get("/api/health").json()
        print("health:", h)
        assert h["version"] == "1.20.0"
        c.patch("/api/settings", json={"file_model": "base"})
        with open(ROOT / "testdata" / "formats" / "short2s.wav", "rb") as wf:
            r = c.post("/api/files/transcribe", files={"file": ("lezione_v12.wav", wf, "audio/wav")})
        assert r.status_code == 200
        jid = r.json()["job_id"]
        t0 = time.time()
        while True:
            j = c.get(f"/api/jobs/{jid}").json()
            if j["status"] in ("done", "error"):
                break
            if time.time() - t0 > 120:
                raise RuntimeError("timeout")
            time.sleep(0.3)
        assert j["status"] == "done", j
        sid = j["session_id"]
        s = c.get(f"/api/sessions/{sid}").json()
        assert s.get("subject") == "" and s.get("tags") == []

        print("1. PATCH materia/tag + filtri/facets nel pacchetto")
        r = c.patch(f"/api/sessions/{sid}", json={"subject": "Chimica", "tags": ["reazione", "Esame"]})
        assert r.status_code == 200 and r.json()["session"]["subject"] == "Chimica"
        fl = c.get("/api/sessions", params={"subject": "chimica", "tag": "esame"}).json()
        assert len(fl["sessions"]) == 1 and fl["facets"]["subjects"][0]["name"] == "Chimica"
        print("   facets:", fl["facets"])

        print("2. Keypoints + context API (json/md/outline) nel pacchetto")
        kp = c.get(f"/api/sessions/{sid}/keypoints").json()
        print("   keypoints:", [(k["index"], k["reasons"]) for k in kp.get("keypoints", [])])
        assert isinstance(kp.get("keypoints"), list)
        ctx = c.get(f"/api/sessions/{sid}/context").json()
        for key in ("session", "instructions", "keypoints", "transcript", "document", "pdf"):
            assert key in ctx, key
        assert ctx["session"]["subject"] == "Chimica" and ctx["session"]["tags"] == ["reazione", "Esame"]
        md = c.get(f"/api/sessions/{sid}/context", params={"format": "md"})
        print("   md:", md.status_code, md.headers.get("content-type"), len(md.text), md.headers.get("content-disposition", "")[:60])
        assert md.status_code == 200 and "# Contesto Sbobina" in md.text and "## Istruzioni per l'AI" in md.text
        outl = c.get(f"/api/sessions/{sid}/context", params={"format": "outline"})
        assert outl.status_code == 200 and outl.text.startswith("# Schema di studio")
        c.close()
    finally:
        if p.poll() is None:
            p.terminate()
            try:
                p.wait(timeout=8)
            except Exception:
                p.kill()

    print("3. Sbobina.exe cli list/context/schema (processo separato con --out)")
    out_json = DATA / "cli-list.json"
    r = subprocess.run([str(EXE), "cli", "list", "--json", "--out", str(out_json)], cwd=str(ROOT), env=env,
                       capture_output=True, timeout=120)
    print("   cli list exit", r.returncode, "| out exists", out_json.exists())
    assert r.returncode == 0 and out_json.exists()
    arr = json.loads(out_json.read_text(encoding="utf-8"))
    assert any(x["id"] == sid and x["subject"] == "Chimica" for x in arr)

    out_ctx = DATA / "cli-context.md"
    r = subprocess.run([str(EXE), "cli", "context", sid, "--format", "md", "--out", str(out_ctx)], cwd=str(ROOT), env=env,
                       capture_output=True, timeout=120)
    print("   cli context exit", r.returncode, "| bytes", out_ctx.stat().st_size if out_ctx.exists() else 0)
    assert r.returncode == 0 and out_ctx.exists() and "# Contesto Sbobina" in out_ctx.read_text(encoding="utf-8")
    assert "Chimica" in out_ctx.read_text(encoding="utf-8")

    out_schema = DATA / "cli-schema.md"
    r = subprocess.run([str(EXE), "cli", "schema", sid, "--out", str(out_schema)], cwd=str(ROOT), env=env,
                       capture_output=True, timeout=120)
    assert r.returncode == 0 and out_schema.exists() and out_schema.read_text(encoding="utf-8").startswith("# Schema di studio")

    print("4. Sbobina.exe cli transcribe (TestClient nel bundle)")
    out_tr = DATA / "cli-transcribe.json"
    out_ctx2 = DATA / "cli-transcribe-context.md"
    r = subprocess.run(
        [str(EXE), "cli", "transcribe", str(ROOT / "testdata" / "formats" / "short2s.wav"), "--model", "base", "--language", "it",
         "--title", "Lezione CLI nel pacchetto", "--subject", "Fisica", "--tags", "onde, esperimento",
         "--out", str(out_tr), "--context-out", str(out_ctx2), "--quiet"],
        cwd=str(ROOT), env=env, capture_output=True, timeout=240,
    )
    print("   cli transcribe exit", r.returncode, "| stderr tail:", (r.stderr or b"").decode("utf-8", "replace")[-200:])
    assert r.returncode == 0 and out_tr.exists(), (r.returncode, r.stderr[-500:])
    result = json.loads(out_tr.read_text(encoding="utf-8"))
    print("   result:", json.dumps(result, ensure_ascii=False)[:200])
    assert result["subject"] == "Fisica" and "esperimento" in result["tags"] and result["segments"] >= 1
    assert out_ctx2.exists() and "## Istruzioni per l'AI" in out_ctx2.read_text(encoding="utf-8")
    print("PACKAGED EXE v1.2 (context + CLI): OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())





