"""Test v1.3: miglioramento audio (funzioni, impostazioni, job e WAV salvato)."""
from __future__ import annotations

import math
import os
import shutil
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
DATA = ROOT / "data-test" / "audio-enhance"
if DATA.exists():
    shutil.rmtree(DATA)
os.environ["SBOBBINATRICE_DATA"] = str(DATA)
os.environ["SBOBBINATRICE_MODELS"] = str(ROOT / "models")

import numpy as np  # noqa: E402

from app import audio as audio_utils  # noqa: E402


def wait_done(c, jid: str) -> dict:
    t0 = time.time()
    while True:
        j = c.get(f"/api/jobs/{jid}").json()
        if j["status"] in ("done", "error", "cancelled"):
            return j
        if time.time() - t0 > 180:
            raise RuntimeError("timeout job")
        time.sleep(0.3)


def main() -> int:
    print("1. Funzioni di miglioramento su voce reale resa soffice e rumorosa (30 s)")
    clean = audio_utils.decode_audio(ROOT / "testdata" / "lezione_demo.mp3")[: 30 * audio_utils.SR]
    rng = np.random.default_rng(7)
    pcm = (clean * 0.3 + rng.normal(0.0, 0.004, len(clean))).astype(np.float32)
    before = audio_utils.analyze_audio(pcm)
    print("   prima:", before)
    assert before["noise_floor_db"] < before["speech_rms_db"] - 5

    off, off_info = audio_utils.enhance_audio(pcm, "off")
    assert off_info["mode"] == "off" and len(off) == len(pcm) and np.array_equal(off, pcm)

    results = {}
    for mode in ("light", "balanced", "strong"):
        t0 = time.perf_counter()
        y, info = audio_utils.enhance_audio(pcm, mode)
        dt = time.perf_counter() - t0
        results[mode] = (y, info)
        after = audio_utils.analyze_audio(y)
        print(f"   {mode}: {dt:.2f}s | denoise {info['denoise']} | gain {info['gain_db']} dB | SNR +{info['snr_gain_db']} dB | after {after}")
        assert len(y) == len(pcm), "la lunghezza (e i tempi) non deve cambiare"
        assert np.isfinite(y).all() and float(np.abs(y).max()) <= 0.999
        assert after["speech_rms_db"] > before["speech_rms_db"] + 2, "il volume del parlato deve aumentare"
    assert results["light"][1]["denoise"] is True and results["balanced"][1]["denoise"] is True
    assert results["balanced"][1]["snr_gain_db"] > 1.0, "il gate deve migliorare il rapporto parlato/rumore"
    assert results["strong"][1]["snr_gain_db"] >= results["balanced"][1]["snr_gain_db"]
    assert results["light"][1]["snr_gain_db"] > 0.0, "anche Leggero deve togliere rumore"

    DATA.mkdir(parents=True, exist_ok=True)
    noisy_wav = DATA / "voce_rumorosa.wav"
    audio_utils.write_wav(noisy_wav, pcm[: 4 * audio_utils.SR])

    print("2. Impostazione audio_enhance (default, validazione, PATCH)")
    from fastapi.testclient import TestClient

    from app.server import create_app

    app = create_app()
    c = TestClient(app)
    st = c.get("/api/settings").json()["settings"]
    print("   default:", st["audio_enhance"])
    assert st["audio_enhance"] == "balanced"
    assert st["language"] == "it", "per ora la lingua predefinita è l'italiano"
    assert c.patch("/api/settings", json={"language": "en"}).status_code == 400
    assert c.patch("/api/settings", json={"language": "auto"}).status_code == 400
    assert [l["code"] for l in c.get("/api/meta").json()["languages"]] == ["it"]
    assert c.patch("/api/settings", json={"audio_enhance": "super"}).status_code == 400
    assert c.patch("/api/settings", json={"audio_enhance": "light"}).json()["settings"]["audio_enhance"] == "light"

    print("3. Job con miglioramento (Bilanciato) → info nella sessione + WAV migliorato")
    c.patch("/api/settings", json={"audio_enhance": "balanced", "file_model": "base", "language": "it"})
    with open(noisy_wav, "rb") as fh:
        r = c.post("/api/files/transcribe", files={"file": ("voce_rumorosa.wav", fh, "audio/wav")})
    assert r.status_code == 200
    j = wait_done(c, r.json()["job_id"])
    assert j["status"] == "done", j
    s1 = c.get(f"/api/sessions/{j['session_id']}").json()
    ae = s1.get("audio_enhance")
    print("   audio_enhance:", {k: ae.get(k) for k in ("mode", "label", "denoise", "gain_db", "snr_gain_db")} if ae else None)
    assert ae and ae["mode"] == "balanced" and ae["denoise"] is True
    assert "before" in ae and "after" in ae and ae["snr_gain_db"] > 0
    assert abs(s1["duration"] - 4.0) < 0.05
    wav = audio_utils.read_wav_pcm(DATA / "sessions" / s1["id"] / "audio.wav")
    stats_wav = audio_utils.analyze_audio(wav)
    assert stats_wav["speech_rms_db"] >= ae["before"]["speech_rms_db"] + 2, stats_wav
    dl = c.get(f"/api/sessions/{s1['id']}/audio/download")
    print("   download audio migliorato:", dl.status_code, dl.headers.get("content-type"), len(dl.content), dl.headers.get("content-disposition", "")[:80])
    assert dl.status_code == 200 and dl.headers["content-type"].startswith("audio/wav")
    assert "attachment" in dl.headers.get("content-disposition", "") and ".wav" in dl.headers.get("content-disposition", "")
    assert dl.content[:4] == b"RIFF" and len(dl.content) == (DATA / "sessions" / s1["id"] / "audio.wav").stat().st_size
    assert "migliorato" in dl.headers.get("content-disposition", "").lower()

    print("4. Job con miglioramento spento → audio originale, nessuna info")
    c.patch("/api/settings", json={"audio_enhance": "off"})
    with open(noisy_wav, "rb") as fh:
        r = c.post("/api/files/transcribe", files={"file": ("voce_rumorosa_off.wav", fh, "audio/wav")})
    j2 = wait_done(c, r.json()["job_id"])
    assert j2["status"] == "done", j2
    s2 = c.get(f"/api/sessions/{j2['session_id']}").json()
    print("   audio_enhance off:", s2.get("audio_enhance"))
    assert s2.get("audio_enhance") is None
    wav2 = audio_utils.read_wav_pcm(DATA / "sessions" / s2["id"] / "audio.wav")
    assert audio_utils.analyze_audio(wav2)["speech_rms_db"] < stats_wav["speech_rms_db"] - 2
    dl2 = c.get(f"/api/sessions/{s2['id']}/audio/download")
    assert dl2.status_code == 200 and "attachment" in dl2.headers.get("content-disposition", "")
    # il contesto include la nuova informazione quando presente
    ctx = c.get(f"/api/sessions/{s1['id']}/context").json()
    assert ctx["session"].get("audio_enhance", {}).get("mode") == "balanced"
    assert c.get("/api/health").json()["active_jobs"] == 0
    print("AUDIO ENHANCE: OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
