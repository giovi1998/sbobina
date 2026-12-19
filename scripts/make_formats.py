"""Genera lo stesso spezzone audio in vari formati e verifica la decodifica dell'app."""
from __future__ import annotations

import sys
import traceback
from fractions import Fraction
from pathlib import Path

import av
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from app.audio import SR, compute_peaks, decode_audio, write_wav  # noqa: E402

OUT = ROOT / "testdata" / "formats"
OUT.mkdir(parents=True, exist_ok=True)

full = decode_audio(ROOT / "testdata" / "lezione_demo.mp3")
clip = (full[: SR * 8] * 32767).astype(np.int16).astype(np.float32) / 32768.0


def encode_audio(path: Path, fmt: str, codec: str, rate: int = SR, bit_rate: int | None = None) -> None:
    with av.open(str(path), "w", format=fmt) as container:
        stream = container.add_stream(codec, rate=rate)
        stream.layout = "mono"
        if bit_rate:
            stream.bit_rate = bit_rate
        pts = 0
        step = 1024
        for i in range(0, len(clip), step):
            chunk = clip[i : i + step].astype(np.float32).reshape(1, -1)
            frame = av.AudioFrame.from_ndarray(chunk, format="flt", layout="mono")
            frame.sample_rate = rate
            frame.pts = pts
            frame.time_base = Fraction(1, rate)
            pts += len(chunk[0])
            for packet in stream.encode(frame):
                container.mux(packet)
        for packet in stream.encode():
            container.mux(packet)


def encode_mp4_with_picture(path: Path) -> None:
    with av.open(str(path), "w", format="mp4") as container:
        v = container.add_stream("mpeg4", rate=5)
        v.width, v.height = 320, 180
        v.pix_fmt = "yuv420p"
        a = container.add_stream("aac", rate=SR)
        a.layout = "mono"
        a.bit_rate = 64000
        # audio
        step = 1024
        pts = 0
        for i in range(0, len(clip), step):
            chunk = clip[i : i + step].astype(np.float32).reshape(1, -1)
            frame = av.AudioFrame.from_ndarray(chunk, format="flt", layout="mono")
            frame.sample_rate = SR
            frame.pts = pts
            pts += len(chunk[0])
            for packet in a.encode(frame):
                container.mux(packet)
        for packet in a.encode():
            container.mux(packet)
        # video: slide colorato con barra
        for k in range(40):
            img = np.zeros((180, 320, 3), dtype=np.uint8)
            img[:, :] = (230, 220, 80) if (k // 5) % 2 else (40, 40, 40)
            img[70:110, 30 + k * 5 : 60 + k * 5] = (20, 20, 20)
            vf = av.VideoFrame.from_ndarray(img, format="rgb24")
            vf.pts = k
            vf.time_base = Fraction(1, 5)
            for packet in v.encode(vf):
                container.mux(packet)
        for packet in v.encode():
            container.mux(packet)


def main() -> int:
    write_wav(OUT / "test.wav", clip)
    try:
        encode_audio(OUT / "test.mp3", "mp3", "libmp3lame", bit_rate=64000)
    except Exception:
        print("mp3 fail"); traceback.print_exc()
    for name, fmt, codec in [
        ("test.m4a", "ipod", "aac"),
        ("test.flac", "flac", "flac"),
        ("test.ogg", "ogg", "libopus"),
        ("test.opus", "ogg", "libopus"),
        ("test.webm", "webm", "libopus"),
        ("test.mkv", "matroska", "libopus"),
    ]:
        try:
            encode_audio(OUT / name, fmt, codec, bit_rate=64000 if codec in ("aac", "libopus", "libvorbis") else None)
        except Exception:
            print(name, "fail"); traceback.print_exc()
    try:
        encode_mp4_with_picture(OUT / "test_video.mp4")
    except Exception:
        print("mp4 video fail"); traceback.print_exc()

    expected = len(clip) / SR
    ok = True
    for p in sorted(OUT.iterdir()):
        try:
            pcm = decode_audio(p)
            dur = len(pcm) / SR
            same = abs(dur - expected) < 0.35 and float(np.abs(pcm).max()) > 0.01
            ok = ok and same
            print(f"{p.name:16s} {p.stat().st_size:9d} bytes -> {dur:5.2f}s (atteso {expected:.2f}) max={float(np.abs(pcm).max()):.2f} {'OK' if same else 'MISMATCH'}")
        except Exception as e:
            ok = False
            print(p.name, "DECODE FAIL", e)
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())

