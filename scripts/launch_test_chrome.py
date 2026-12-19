"""Avvia Chromium headless di Playwright con CDP (per i test UI)."""
from __future__ import annotations

import os
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
import sys
PORT = os.environ.get("CHROME_CDP_PORT", "9222")
PROFILE = ROOT / "data-test" / ("pw-chrome-profile" + os.environ.get("CHROME_CDP_PROFILE_SUFFIX", ""))
if len(sys.argv) > 1: PORT = sys.argv[1]
CHROME = Path(os.environ["LOCALAPPDATA"]) / "ms-playwright" / "chromium-1228" / "chrome-win64" / "chrome.exe"
PROFILE.mkdir(parents=True, exist_ok=True)

args = [
    str(CHROME),
    "--headless=new",
    f"--remote-debugging-port={PORT}",
    "--remote-debugging-address=127.0.0.1",
    "--window-size=1440,920",
    "--no-sandbox",
    "--disable-gpu",
    "--autoplay-policy=no-user-gesture-required",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-background-mode",
    f"--user-data-dir={PROFILE}",
    "about:blank",
]
p = subprocess.Popen(args, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
print("test chromium pid", p.pid, flush=True)
try:
    p.wait(timeout=3600)
except subprocess.TimeoutExpired:
    p.kill()

