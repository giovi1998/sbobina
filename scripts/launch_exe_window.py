"""Avvia Sbobina.exe in modalità finestra (Edge/Chrome app) con CDP per i test UI."""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
EXE = ROOT / "dist" / "Sbobina" / "Sbobina.exe"
DATA = ROOT / "data-test" / "exe-ui-data"
if "--keep-data" not in sys.argv and DATA.exists():
    shutil.rmtree(DATA)

env = os.environ.copy()
env["SBOBBINATRICE_DATA"] = str(DATA)
env["SBOBBINATRICE_BROWSER_DEBUG_PORT"] = "9333"
for k in ("SBOBBINATRICE_MODELS", "SBOBBINATRICE_TEST_STREAM_WAV", "SBOBBINATRICE_TEST_STREAM_SPEED",
          "PYTHONNET_RUNTIME", "PYTHONNET_CORECLR_RUNTIME_CONFIG",
          "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS"):
    env.pop(k, None)

p = subprocess.Popen(
    [str(EXE)],
    cwd=str(ROOT), env=env,
    stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
)
(ROOT / "data-test" / "exe-ui.pid").write_text(str(p.pid), encoding="utf-8")
print("Sbobina window pid", p.pid, flush=True)
try:
    p.wait(timeout=900)
except subprocess.TimeoutExpired:
    p.kill()
print("Sbobina window exit", p.returncode, flush=True)
