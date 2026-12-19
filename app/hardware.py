"""Rilevamento delle capacità del PC per scegliere i modelli Whisper."""

from __future__ import annotations

import logging
import os
import platform
import shutil
import subprocess
from typing import Any

from .store import now_iso

logger = logging.getLogger("sbobina.hardware")


def _run_hidden(args: list[str], timeout: float = 5.0) -> subprocess.CompletedProcess:
    kwargs: dict[str, Any] = {}
    if os.name == "nt":
        kwargs["creationflags"] = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    return subprocess.run(args, capture_output=True, text=True, timeout=timeout, check=False, **kwargs)


def _cpu_name() -> str:
    if os.name == "nt":
        try:
            import winreg

            key = winreg.OpenKey(
                winreg.HKEY_LOCAL_MACHINE, r"HARDWARE\DESCRIPTION\System\CentralProcessor\0"
            )
            value = winreg.QueryValueEx(key, "ProcessorNameString")[0]
            winreg.CloseKey(key)
            if value:
                return str(value).strip()
        except Exception:  # noqa: BLE001
            pass
    return platform.processor() or platform.machine() or "CPU"


def _gpus() -> list[dict[str, Any]]:
    gpus: list[dict[str, Any]] = []
    exe = shutil.which("nvidia-smi")
    if os.name == "nt" and not exe:
        candidate = os.path.join(os.environ.get("SystemRoot", r"C:\Windows"), "System32", "nvidia-smi.exe")
        if os.path.isfile(candidate):
            exe = candidate
    if exe:
        try:
            out = _run_hidden(
                [exe, "--query-gpu=name,memory.total", "--format=csv,noheader,nounits"], timeout=4.0
            ).stdout
            for line in out.splitlines():
                parts = [part.strip() for part in line.split(",")]
                if len(parts) >= 2 and parts[0]:
                    vram: int | None = None
                    try:
                        vram = int(float(parts[1]))
                    except (TypeError, ValueError):
                        pass
                    gpus.append({"name": parts[0], "vram_mb": vram, "vendor": "NVIDIA"})
        except Exception:  # noqa: BLE001
            logger.debug("nvidia-smi non disponibile", exc_info=True)

    if not gpus and os.name == "nt":
        try:
            out = _run_hidden(
                [
                    "powershell.exe",
                    "-NoProfile",
                    "-Command",
                    "(Get-CimInstance Win32_VideoController | Select-Object -ExpandProperty Name) -join '|'",
                ],
                timeout=8.0,
            ).stdout
            for name in out.strip().split("|"):
                name = name.strip()
                if name:
                    gpus.append({"name": name, "vram_mb": None, "vendor": ""})
        except Exception:  # noqa: BLE001
            logger.debug("Rilevamento GPU di fallback non riuscito", exc_info=True)
    return gpus


def recommend(threads: int, ram_gb: float) -> dict[str, str]:
    """Sceglie modelli adatti in base a thread CPU e RAM (stime prudenti)."""
    if ram_gb < 5.5 or threads <= 2:
        file_model, live_model = "tiny", "tiny"
        why = "PC con poca memoria o pochi thread: Tiny è il più leggero e veloce."
    elif ram_gb < 7.4 or threads <= 4:
        file_model, live_model = "base", "tiny"
        why = "Risorse contenute: Base per i file, Tiny per il live."
    elif ram_gb >= 24 and threads >= 16:
        file_model, live_model = "medium", "small"
        why = "PC potente: Medium per i file e Small per il live danno la massima qualità."
    else:
        file_model, live_model = "small", "base"
        why = "Configurazione equilibrata: Small per i file e Base per il live."
    return {"file_model": file_model, "live_model": live_model, "why": why}


def detect_hardware(disk_path: str | None = None) -> dict[str, Any]:
    """Rileva CPU, RAM, GPU e disco. Non lancia eccezioni: valori di ripiego sicuri."""
    try:
        import psutil
    except Exception:  # noqa: BLE001
        psutil = None  # type: ignore[assignment]

    threads = os.cpu_count() or 4
    physical: int | None = None
    ram_total_gb = 0.0
    ram_available_gb = 0.0
    freq_mhz: float | None = None
    if psutil is not None:
        try:
            physical = psutil.cpu_count(logical=False)
        except Exception:  # noqa: BLE001
            physical = None
        try:
            vm = psutil.virtual_memory()
            ram_total_gb = round(vm.total / 2**30, 1)
            ram_available_gb = round(vm.available / 2**30, 1)
        except Exception:  # noqa: BLE001
            pass
        try:
            freq = psutil.cpu_freq()
            if freq and freq.max:
                freq_mhz = round(float(freq.max), 0)
        except Exception:  # noqa: BLE001
            pass

    if ram_total_gb == 0.0 and os.name == "nt":
        # Fallback senza psutil (Windows): GlobalMemoryStatusEx.
        try:
            import ctypes

            class _MemStatus(ctypes.Structure):
                _fields_ = [
                    ("dwLength", ctypes.c_ulong),
                    ("dwMemoryLoad", ctypes.c_ulong),
                    ("ullTotalPhys", ctypes.c_ulonglong),
                    ("ullAvailPhys", ctypes.c_ulonglong),
                    ("ullTotalPageFile", ctypes.c_ulonglong),
                    ("ullAvailPageFile", ctypes.c_ulonglong),
                    ("ullTotalVirtual", ctypes.c_ulonglong),
                    ("ullAvailVirtual", ctypes.c_ulonglong),
                    ("ullAvailExtendedVirtual", ctypes.c_ulonglong),
                ]

            status = _MemStatus()
            status.dwLength = ctypes.sizeof(_MemStatus)
            if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(status)):
                ram_total_gb = round(status.ullTotalPhys / 2**30, 1)
                ram_available_gb = round(status.ullAvailPhys / 2**30, 1)
        except Exception:  # noqa: BLE001
            pass

    try:
        usage = shutil.disk_usage(disk_path or os.getcwd())
        disk_free_gb = round(usage.free / 2**30, 1)
        disk_total_gb = round(usage.total / 2**30, 1)
    except Exception:  # noqa: BLE001
        disk_free_gb, disk_total_gb = 0.0, 0.0

    gpus = _gpus()
    rec = recommend(threads, ram_total_gb)
    gpu = gpus[0]["name"] if gpus else None
    gpu_note = (
        f"Scheda video rilevata ({gpu}) ma non usata per la trascrizione: questa versione usa la CPU int8, "
        "più compatibile e affidabile. La GPU resta disponibile per il resto del sistema."
        if gpus
        else "Nessuna GPU rilevata: la trascrizione usa la CPU in modalità int8."
    )
    return {
        "cpu_name": _cpu_name(),
        "threads": threads,
        "physical_cores": physical,
        "freq_mhz": freq_mhz,
        "ram_total_gb": ram_total_gb,
        "ram_available_gb": ram_available_gb,
        "gpus": gpus,
        "gpu_usable": False,
        "gpu_note": gpu_note,
        "acceleration": f"CPU · int8 · {threads} thread",
        "disk_free_gb": disk_free_gb,
        "disk_total_gb": disk_total_gb,
        "recommended": rec,
        "checked_at": now_iso(),
    }
