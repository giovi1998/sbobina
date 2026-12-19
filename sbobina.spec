# -*- mode: python ; coding: utf-8 -*-
"""Spec PyInstaller di Sbobina (pacchetto one-folder per Windows x64)."""

from pathlib import Path

from PyInstaller.utils.hooks import collect_data_files, collect_submodules, copy_metadata

PROJECT = Path(SPECPATH).resolve()

# --- risorse dell'interfaccia (HTML, CSS, JS, font, icone) -----------------
datas = [(str(PROJECT / "app" / "static"), "static")]
datas += collect_data_files("faster_whisper")
datas += collect_data_files("ctranslate2")
datas += collect_data_files("onnxruntime")
datas += collect_data_files("sherpa_onnx")

# --- moduli importati dinamicamente ----------------------------------------
hiddenimports = []
hiddenimports += collect_submodules("faster_whisper")
hiddenimports += collect_submodules("ctranslate2")
hiddenimports += collect_submodules("tokenizers")
hiddenimports += collect_submodules("huggingface_hub")
hiddenimports += collect_submodules("sherpa_onnx")
hiddenimports += collect_submodules("uvicorn")
hiddenimports += [
    "onnxruntime",
    "sherpa_onnx",
    "multipart",
    "python_multipart",
    "anyio._backends._asyncio",
    "truststore",
]

# --- metadati (importlib.metadata li usa in alcuni punti) -------------------
for _dist in (
    "faster_whisper",
    "ctranslate2",
    "onnxruntime",
    "tokenizers",
    "huggingface_hub",
    "numpy",
    "fastapi",
    "uvicorn",
    "av",
):
    try:
        datas += copy_metadata(_dist)
    except Exception:  # noqa: BLE001
        pass

excludes = [
    "torch",
    "torchvision",
    "torchaudio",
    "scipy",
    "matplotlib",
    "pandas",
    "PIL",
    "pytest",
    "IPython",
    "jupyter",
    "notebook",
    "tkinter",
    "_tkinter",
    "PyQt5",
    "PyQt6",
    "PySide6",
    "wx",
    "cv2",
    "numba",
    "webview",
    "clr",
    "pythonnet",
    "clr_loader",
    "sympy",
]

a = Analysis(
    [str(PROJECT / "launcher.py")],
    pathex=[str(PROJECT)],
    binaries=[],
    datas=datas,
    hiddenimports=hiddenimports,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=excludes,
    noarchive=False,
    optimize=0,
)

pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name="Sbobina",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
    icon=str(PROJECT / "app" / "static" / "icon.ico"),
    version=str(PROJECT / "version_info.txt"),
)

coll = COLLECT(
    exe,
    a.binaries,
    a.datas,
    strip=False,
    upx=False,
    upx_exclude=[],
    name="Sbobina",
)
