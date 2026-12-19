"""Avvio desktop di Sbobina: server locale + finestra applicazione Chromium (Edge/Chrome)."""

from __future__ import annotations

import argparse
import logging
import os
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.request
import webbrowser
from logging.handlers import RotatingFileHandler
from pathlib import Path

from . import APP_NAME, APP_VERSION, paths

logger = logging.getLogger("sbobina.desktop")


def setup_logging() -> None:
    """Log su file (la finestra PyInstaller non ha console)."""
    try:
        paths.logs_dir().mkdir(parents=True, exist_ok=True)
        # In modalità finestra (console=False) stdout/stderr possono essere None:
        # alcune librerie (uvicorn, ecc.) li usano comunque.
        if sys.stdout is None:
            sys.stdout = open(paths.log_file(), "a", encoding="utf-8", buffering=1)  # noqa: SIM115
        if sys.stderr is None:
            sys.stderr = sys.stdout
        handler = RotatingFileHandler(
            paths.log_file(), maxBytes=1_500_000, backupCount=2, encoding="utf-8"
        )
        handler.setFormatter(
            logging.Formatter("%(asctime)s %(levelname)s %(name)s: %(message)s")
        )
        root = logging.getLogger()
        root.setLevel(logging.INFO)
        root.addHandler(handler)
        if not getattr(sys, "frozen", False) and sys.stderr is not None:
            stream = logging.StreamHandler(sys.stderr)
            stream.setFormatter(logging.Formatter("%(levelname)s %(name)s: %(message)s"))
            root.addHandler(stream)
        for name in ("uvicorn", "uvicorn.error", "uvicorn.access", "httpx", "huggingface_hub"):
            logging.getLogger(name).setLevel(logging.WARNING)
    except Exception:  # noqa: BLE001
        pass


def _show_error_box(title: str, text: str) -> None:
    """Messaggio di errore comprensibile anche senza console (exe windowed)."""
    logger.error("%s — %s", title, text)
    if os.name == "nt":
        try:
            import ctypes

            ctypes.windll.user32.MessageBoxW(0, text, title, 0x10)
        except Exception:  # noqa: BLE001
            pass


def _free_port() -> int:
    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
    sock.close()
    return port


def _wait_health(url: str, timeout: float = 30.0) -> bool:
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url + "/api/health", timeout=2) as resp:
                if resp.status == 200:
                    return True
        except Exception:  # noqa: BLE001
            time.sleep(0.15)
    return False


def _find_app_browser() -> str | None:
    """Trova Microsoft Edge (preferito, preinstallato) o Chrome/Chromium."""
    candidates: list[str] = []
    if os.name == "nt":
        env = os.environ
        pf86 = env.get("ProgramFiles(x86)", r"C:\Program Files (x86)")
        pf = env.get("ProgramFiles", r"C:\Program Files")
        local = env.get("LOCALAPPDATA", "")
        candidates += [
            os.path.join(pf86, "Microsoft", "Edge", "Application", "msedge.exe"),
            os.path.join(pf, "Microsoft", "Edge", "Application", "msedge.exe"),
            os.path.join(local, "Microsoft", "Edge", "Application", "msedge.exe"),
            os.path.join(pf, "Google", "Chrome", "Application", "chrome.exe"),
            os.path.join(pf86, "Google", "Chrome", "Application", "chrome.exe"),
            os.path.join(local, "Google", "Chrome", "Application", "chrome.exe"),
        ]
    for name in ("msedge", "microsoft-edge", "google-chrome", "chrome", "chromium", "chromium-browser"):
        found = shutil.which(name)
        if found:
            candidates.append(found)
    seen: set[str] = set()
    for candidate in candidates:
        if not candidate:
            continue
        path = os.path.abspath(candidate)
        key = path.lower()
        if key in seen:
            continue
        seen.add(key)
        if os.path.isfile(path):
            return path
    return None


def _launch_app_window(url: str, profile_dir: Path) -> subprocess.Popen | None:
    """Apre una finestra applicazione (senza barra degli indirizzi) con Edge/Chrome."""
    browser = _find_app_browser()
    if browser is None:
        return None
    profile_dir.mkdir(parents=True, exist_ok=True)
    args = [
        browser,
        f"--app={url}",
        f"--user-data-dir={profile_dir}",
        "--window-size=1460,950",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-background-mode",
        "--disable-session-crashed-bubble",
        "--disable-features=Translate",
        # Necessario in ambienti dove il sandbox del browser non è disponibile:
        # senza questo flag la finestra app può restare bianca (verificato su Edge).
        "--no-sandbox",
    ]
    # Solo per test automatici: porta CDP per collegare Playwright alla finestra reale.
    debug_port = os.environ.get("SBOBBINATRICE_BROWSER_DEBUG_PORT")
    if debug_port:
        args += [f"--remote-debugging-port={debug_port}", "--remote-debugging-address=127.0.0.1"]

    logger.info("Apro la finestra applicazione con %s (profilo %s)", browser, profile_dir)
    creationflags = 0
    if os.name == "nt":
        creationflags = getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0)
    return subprocess.Popen(
        args,
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        creationflags=creationflags,
    )


def run_desktop(host: str = "127.0.0.1", port: int | None = None) -> int:
    import uvicorn

    from .server import create_app

    app = create_app()
    port = port or _free_port()
    url = f"http://{host}:{port}"

    config = uvicorn.Config(
        app,
        host=host,
        port=port,
        log_level="warning",
        access_log=False,
        log_config=None,
    )
    server = uvicorn.Server(config)
    thread = threading.Thread(target=server.run, daemon=True, name="uvicorn")
    thread.start()
    if not _wait_health(url):
        _show_error_box(
            APP_NAME,
            "Il server locale non ha risposto in tempo.\n\nChiudi e riapri Sbobina; se il problema continua, controlla i log nella cartella dati.",
        )
        return 1

    profile_root = paths.data_dir() / "browser-profile"
    profile_dir = profile_root / f"run-{os.getpid()}"
    browser_proc: subprocess.Popen | None = None
    try:
        browser_proc = _launch_app_window(url, profile_dir)
        if browser_proc is None:
            logger.warning("Nessun browser Chromium trovato: apro il browser predefinito")
            try:
                webbrowser.open(url)
            except Exception:  # noqa: BLE001
                pass
            _show_error_box(
                APP_NAME,
                "Non trovo Microsoft Edge o Google Chrome.\n\n"
                f"Ho aperto Sbobina nel browser predefinito: {url}\n"
                "Per chiudere l'applicazione, chiudi questa finestra di dialogo e termina Sbobina.exe.",
            )
            while True:
                time.sleep(3600)
        logger.info("Finestra applicazione avviata (pid %s); in attesa della chiusura…", browser_proc.pid)
        browser_proc.wait()
        logger.info("Finestra chiusa (exit %s)", browser_proc.returncode)
    except KeyboardInterrupt:
        logger.info("Interruzione da tastiera")
    except Exception as exc:  # noqa: BLE001
        logger.exception("Errore nell'avvio della finestra applicazione")
        _show_error_box(APP_NAME, f"Non riesco ad aprire la finestra di Sbobina.\n\n{exc}")
    finally:
        try:
            app.state.live.shutdown()
        except Exception:  # noqa: BLE001
            pass
        server.should_exit = True
        try:
            thread.join(timeout=3)
        except Exception:  # noqa: BLE001
            pass
        try:
            if profile_dir.exists():
                shutil.rmtree(profile_dir, ignore_errors=True)
        except Exception:  # noqa: BLE001
            pass
    return 0


def main(argv: list[str] | None = None) -> int:
    raw_args = list(sys.argv[1:] if argv is None else argv)
    if raw_args and raw_args[0] in ("cli", "--cli"):
        setup_logging()
        from .cli import main as cli_main

        return cli_main(raw_args[1:])
    parser = argparse.ArgumentParser(prog="sbobina", description="Sbobina — sbobbinatrice locale")
    parser.add_argument("--no-window", action="store_true", help="Avvia solo il server HTTP (sviluppo/test)")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=0)
    args = parser.parse_args(raw_args)

    if getattr(sys, "frozen", False):
        try:
            import multiprocessing

            multiprocessing.freeze_support()
        except Exception:  # noqa: BLE001
            pass

    setup_logging()

    if args.no_window:
        import uvicorn

        from .server import create_app

        app = create_app()
        port = args.port or 8765
        uvicorn.run(app, host=args.host, port=port, log_level="warning", access_log=False, log_config=None)
        return 0

    return run_desktop(args.host, args.port or None)


if __name__ == "__main__":
    raise SystemExit(main())
