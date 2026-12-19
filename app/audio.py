"""Decodifica audio/video, WAV normalizzato e forma d'onda."""

from __future__ import annotations

import math
import wave
from pathlib import Path
from typing import Callable

import numpy as np

SR = 16000  # frequenza di campionamento usata da Whisper


class AudioDecodeError(Exception):
    """Errore leggibile durante la decodifica di un file."""


def decode_audio(path: str | Path, on_progress: Callable[[float], None] | None = None) -> np.ndarray:
    """Decodifica qualsiasi formato supportato da FFmpeg (tramite PyAV) in
    float32 mono 16 kHz. Restituisce un array di campioni in [-1, 1]."""
    import av

    path = str(path)
    try:
        container = av.open(path)
    except Exception as exc:  # noqa: BLE001
        raise AudioDecodeError(
            "Non riesco ad aprire il file: potrebbe non essere un formato audio/video supportato."
        ) from exc

    try:
        with container:
            stream = next((s for s in container.streams if s.type == "audio"), None)
            if stream is None:
                raise AudioDecodeError("Il file non contiene una traccia audio.")

            total = 0.0
            try:
                if container.duration:
                    total = max(total, container.duration / 1_000_000)
            except Exception:  # noqa: BLE001
                pass
            try:
                if stream.duration and stream.time_base:
                    total = max(total, float(stream.duration * stream.time_base))
            except Exception:  # noqa: BLE001
                pass

            resampler = av.audio.resampler.AudioResampler(format="s16", layout="mono", rate=SR)
            chunks: list[np.ndarray] = []
            last_reported = -1.0

            def drain(frames) -> None:
                if not frames:
                    return
                if isinstance(frames, av.AudioFrame):
                    frames = [frames]
                for out in frames:
                    chunks.append(out.to_ndarray().reshape(-1))

            for frame in container.decode(stream):
                drain(resampler.resample(frame))
                if on_progress is not None and total > 0:
                    try:
                        t = float(frame.time) if frame.time is not None else 0.0
                        frac = min(0.99, max(0.0, t / total))
                        if frac - last_reported >= 0.005:
                            last_reported = frac
                            on_progress(frac)
                    except Exception:  # noqa: BLE001
                        pass
            drain(resampler.resample(None))
    except AudioDecodeError:
        raise
    except Exception as exc:  # noqa: BLE001
        raise AudioDecodeError(f"Errore durante la lettura dell'audio: {exc}") from exc

    if not chunks:
        raise AudioDecodeError("La traccia audio è vuota o non decodificabile.")

    pcm = np.concatenate(chunks).astype(np.float32) / 32768.0
    if pcm.size == 0 or not np.isfinite(pcm).any():
        raise AudioDecodeError("La traccia audio è vuota o non decodificabile.")
    # limita eventuali valori fuori scala introdotti da sorgenti particolari
    np.clip(pcm, -1.0, 1.0, out=pcm)
    if on_progress is not None:
        on_progress(1.0)
    return pcm


def duration_of(pcm: np.ndarray) -> float:
    return float(len(pcm)) / SR


def write_wav(path: str | Path, pcm: np.ndarray) -> float:
    """Scrive un WAV PCM 16-bit mono 16 kHz, a blocchi per non duplicare la memoria."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    total = 0
    with wave.open(str(path), "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(SR)
        step = SR * 60  # blocchi da 60 secondi
        for start in range(0, len(pcm), step):
            block = pcm[start : start + step]
            pcm16 = (np.clip(block, -1.0, 1.0) * 32767.0).astype("<i2")
            wav.writeframes(pcm16.tobytes())
            total += len(pcm16)
    return float(total) / SR


def wav_info(path: str | Path) -> dict:
    with wave.open(str(path), "rb") as wav:
        return {
            "channels": wav.getnchannels(),
            "width": wav.getsampwidth(),
            "rate": wav.getframerate(),
            "frames": wav.getnframes(),
            "duration": wav.getnframes() / float(wav.getframerate() or SR),
        }


def read_wav_pcm(path: str | Path) -> np.ndarray:
    with wave.open(str(path), "rb") as wav:
        raw = wav.readframes(wav.getnframes())
    return np.frombuffer(raw, dtype="<i2").astype(np.float32) / 32768.0


N_PEAKS = 1200


def compute_peaks(pcm: np.ndarray, buckets: int = N_PEAKS) -> list[float]:
    """Profilo di ampiezza normalizzato (0..1) per disegnare la forma d'onda."""
    n = len(pcm)
    if n == 0:
        return []
    buckets = max(1, min(buckets, n))
    edges = np.linspace(0, n, buckets + 1, dtype=np.int64)
    vals = np.empty(buckets, dtype=np.float64)
    for i in range(buckets):
        a = int(edges[i])
        b = max(a + 1, int(edges[i + 1]))
        block = pcm[a:b].astype(np.float32, copy=False)
        vals[i] = math.sqrt(float(np.mean(block * block, dtype=np.float64)))
    peak = float(vals.max())
    if peak <= 0:
        return [0.0] * buckets
    # leggera compressione: rende visibili anche le parti parlate più piano
    out = np.clip(vals / peak, 0.0, 1.0) ** 0.72
    return [round(float(v), 3) for v in out]


def peaks_from_wav(path: str | Path, buckets: int = N_PEAKS) -> list[float]:
    pcm = read_wav_pcm(path)
    return compute_peaks(pcm, buckets)


# ---------------------------------------------------------------------------
# Miglioramento audio: riduzione del rumore, pulizia delle basse frequenze,
# normalizzazione del volume. Tutto in numpy, senza librerie o servizi esterni.
# ---------------------------------------------------------------------------
AUDIO_ENHANCE_MODES = ("off", "light", "balanced", "strong")
ENHANCE_LABELS = {
    "off": "Spento",
    "light": "Leggero",
    "balanced": "Bilanciato",
    "strong": "Forte",
}

_ENHANCE_PRESETS = {
    "light": {"alpha": 1.0, "floor": 0.45, "target_db": -22.5, "max_gain_db": 10.0, "denoise": True},
    "balanced": {"alpha": 1.5, "floor": 0.28, "target_db": -22.0, "max_gain_db": 12.0, "denoise": True},
    "strong": {"alpha": 2.2, "floor": 0.14, "target_db": -21.0, "max_gain_db": 15.0, "denoise": True},
}

_STFT_N = 512
_STFT_HOP = 160
_ENH_BLOCK = 320  # 20 ms a 16 kHz


def _frame_db(x: np.ndarray, block: int = _ENH_BLOCK) -> np.ndarray:
    m = len(x) // block
    if m <= 0:
        return np.zeros(1, dtype=np.float32)
    frames = np.asarray(x[: m * block], dtype=np.float64).reshape(m, block)
    energy = np.mean(frames * frames, axis=1)
    return 20.0 * np.log10(np.maximum(np.sqrt(np.maximum(energy, 0.0)), 1e-10))


def analyze_audio(pcm: np.ndarray) -> dict:
    """Statistiche semplici del livello audio (dBFS) per confrontare prima/dopo."""
    x = np.asarray(pcm, dtype=np.float32)
    if x.size == 0:
        return {"rms_db": -120.0, "peak_db": -120.0, "noise_floor_db": -120.0, "speech_rms_db": -120.0, "silence_pct": 100.0}
    dbs = _frame_db(x)
    noise_db = float(np.percentile(dbs, 10))
    energy = 10.0 ** (dbs / 10.0)
    active = dbs > max(noise_db + 8.0, -55.0)
    speech_db = float(10.0 * np.log10(max(float(np.mean(energy[active])), 1e-12))) if bool(active.any()) else float(np.median(dbs))
    rms = float(np.sqrt(np.mean(np.asarray(x, dtype=np.float64) ** 2)))
    peak = float(np.max(np.abs(x)))
    return {
        "rms_db": round(20.0 * math.log10(max(rms, 1e-10)), 1),
        "peak_db": round(20.0 * math.log10(max(peak, 1e-10)), 1),
        "noise_floor_db": round(noise_db, 1),
        "speech_rms_db": round(speech_db, 1),
        "silence_pct": round(float(np.mean(dbs < noise_db + 6.0)) * 100.0, 1),
    }


def _noise_spectrum(x: np.ndarray, n_fft: int = _STFT_N) -> np.ndarray | None:
    """Spettro medio dei frame più silenziosi: stima il rumore di fondo stazionario."""
    m = len(x) // _ENH_BLOCK
    if m < 20:
        return None
    energy = np.mean(np.asarray(x[: m * _ENH_BLOCK], dtype=np.float32).reshape(m, _ENH_BLOCK) ** 2, axis=1)
    threshold = float(np.percentile(energy, 20))
    idx = np.where(energy <= threshold)[0]
    if idx.size == 0:
        return None
    step = max(1, idx.size // 300)
    picked = idx[::step][:300]
    window = np.hanning(n_fft).astype(np.float32)
    frames = np.zeros((len(picked), n_fft), dtype=np.float32)
    for i, block_idx in enumerate(picked):
        center = int(block_idx) * _ENH_BLOCK + _ENH_BLOCK // 2
        start = center - n_fft // 2
        a = max(0, start)
        b = min(len(x), start + n_fft)
        seg = x[a:b]
        off = a - start
        frames[i, off : off + len(seg)] = seg
        frames[i] *= window
    spec = np.fft.rfft(frames, axis=1)
    noise = np.sqrt(np.mean(np.abs(spec) ** 2, axis=0)).astype(np.float32)
    return np.maximum(noise, 1e-7)


def _spectral_denoise(x: np.ndarray, noise: np.ndarray, alpha: float, floor: float) -> np.ndarray:
    """Spectral gating a blocchi con overlap-add; mantiene identica la lunghezza."""
    n_fft, hop = _STFT_N, _STFT_HOP
    win = np.hanning(n_fft).astype(np.float32)
    freqs = np.fft.rfftfreq(n_fft, 1.0 / SR)
    # maschera passa-alto morbida: attenua ronzio e vibrazioni sotto ~110 Hz
    highpass = np.clip((freqs - 55.0) / 55.0, 0.0, 1.0).astype(np.float32)
    noise_power = (noise.astype(np.float64) ** 2) * float(alpha)
    pad = n_fft
    xp = np.zeros(len(x) + 2 * pad, dtype=np.float32)
    xp[pad : pad + len(x)] = x
    total = 1 + (len(xp) - n_fft) // hop
    out = np.zeros(len(xp), dtype=np.float32)
    wsum = np.zeros(len(xp), dtype=np.float32)
    chunk = 8000
    for f0 in range(0, total, chunk):
        cnt = min(chunk, total - f0)
        off = f0 * hop
        seg = xp[off : off + (cnt - 1) * hop + n_fft]
        frames = np.lib.stride_tricks.sliding_window_view(seg, n_fft)[::hop][:cnt]
        spec = np.fft.rfft(frames * win, axis=1)
        power = np.abs(spec) ** 2
        snr = power / np.maximum(noise_power[None, :], 1e-18)
        gain = np.sqrt(np.maximum(0.0, 1.0 - 1.0 / np.maximum(snr, 1e-9)))
        gain = np.maximum(gain, floor)
        # smoothing in frequenza e nel tempo per evitare artefatti "musicali"
        gp = np.pad(gain, ((0, 0), (1, 1)), mode="edge")
        gain = 0.25 * gp[:, :-2] + 0.5 * gp[:, 1:-1] + 0.25 * gp[:, 2:]
        gt = np.pad(gain, ((1, 1), (0, 0)), mode="edge")
        gain = 0.25 * gt[:-2] + 0.5 * gt[1:-1] + 0.25 * gt[2:]
        gain *= highpass[None, :]
        res = np.fft.irfft(spec * gain, n=n_fft, axis=1).astype(np.float32)
        for i in range(n_fft):
            out[off + i : off + i + cnt * hop : hop] += res[:, i] * win[i]
            wsum[off + i : off + i + cnt * hop : hop] += win[i] * win[i]
    out /= np.maximum(wsum, 1e-8)
    return out[pad : pad + len(x)].astype(np.float32, copy=False)


def _normalize_volume(y: np.ndarray, target_db: float, max_gain_db: float) -> tuple[np.ndarray, float, float]:
    """Porta il livello del parlato al target; limita dolcemente i picchi a ~1."""
    y = np.asarray(y, dtype=np.float32).copy()
    dbs = _frame_db(y)
    noise_db = float(np.percentile(dbs, 10))
    energy = 10.0 ** (dbs / 10.0)
    active = dbs > max(noise_db + 8.0, -55.0)
    if bool(active.any()):
        speech_db = float(10.0 * np.log10(max(float(np.mean(energy[active])), 1e-12)))
    else:
        speech_db = float(np.median(dbs))
    # Alza solo i file troppo piano: non abbassa quelli già forti.
    gain_db = float(np.clip(target_db - speech_db, 0.0, max_gain_db))
    gain = 10.0 ** (gain_db / 20.0)
    y *= gain
    # Limitatore morbido: sotto 0.9 non tocca nulla, sopra comprime verso 1.0.
    a = np.abs(y)
    over = a > 0.9
    clipped = float(np.mean(a > 1.0)) * 100.0
    if bool(over.any()):
        sign = np.sign(y[over])
        y[over] = sign * (0.9 + 0.099 * np.tanh((a[over] - 0.9) / 0.099))
    np.clip(y, -0.999, 0.999, out=y)
    return y, round(gain_db, 1), round(clipped, 3)


def enhance_audio(pcm: np.ndarray, mode: str = "balanced") -> tuple[np.ndarray, dict]:
    """Migliora l'audio prima della trascrizione e della riproduzione.

    Restituisce ``(pcm_migliorato, info)``. La lunghezza e i tempi restano
    identici (nessuno spostamento dei timestamp). Con ``mode="off"`` copia
    l'audio così com'è.
    """
    mode = str(mode or "balanced").lower()
    x = np.asarray(pcm, dtype=np.float32)
    before = analyze_audio(x)
    if mode in ("off", "none", "") or mode not in _ENHANCE_PRESETS:
        return x.copy(), {"mode": "off", "denoise": False, "before": before, "after": before}
    preset = _ENHANCE_PRESETS[mode]
    x = x - np.float32(np.mean(x, dtype=np.float64))  # toglie eventuale DC offset
    denoised = False
    y = x
    if preset.get("denoise", True):
        noise = _noise_spectrum(x)
        if noise is not None:
            y = _spectral_denoise(x, noise, preset["alpha"], preset["floor"])
            denoised = True
    y, gain_db, clipped_before_limit = _normalize_volume(y, preset["target_db"], preset["max_gain_db"])
    after = analyze_audio(y)
    info = {
        "mode": mode,
        "label": ENHANCE_LABELS.get(mode, mode),
        "denoise": denoised,
        "gain_db": gain_db,
        "before": before,
        "after": after,
        "noise_reduction_db": round(float(before["noise_floor_db"]) - float(after["noise_floor_db"]), 1),
        "snr_gain_db": round(
            (float(after["speech_rms_db"]) - max(float(after["noise_floor_db"]), -70.0))
            - (float(before["speech_rms_db"]) - max(float(before["noise_floor_db"]), -70.0)),
            1,
        ),
        "gain_clipped_pct": clipped_before_limit,
    }
    return y, info
