"""NeuroCanvas: double-clickable standalone launcher for Windows/macOS/Linux.

The desktop distribution bundles Python, MNE, NeuroKit2, SciPy, the API, and
the built web interface. No Python installation, repository clone, folder
selection or network connection is required after download.
"""
from __future__ import annotations

import asyncio
import json
import locale
import multiprocessing
import os
from pathlib import Path
import socket
import sys
import threading
import time
import urllib.error
import urllib.request
import webbrowser

_LOG_STREAMS = []


def diagnostic(stage: str) -> None:
    """Opt-in startup trace for packaging CI; never logs recording contents."""
    destination = os.getenv("NEUROCANVAS_DIAGNOSTIC_FILE", "")
    if not destination:
        return
    try:
        with Path(destination).open("a", encoding="utf-8") as output:
            output.write(f"{time.monotonic():.3f} {stage}\n")
    except OSError:
        pass


def bundle_root() -> Path:
    """PyInstaller --onedir data root, or source checkout for development."""
    if hasattr(sys, "_MEIPASS"):
        return Path(sys._MEIPASS)
    return Path(__file__).resolve().parent.parent


def interface_directory() -> Path:
    return bundle_root() / "frontend" / "dist"


def select_free_port() -> socket.socket:
    listener = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    listener.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    listener.bind(("127.0.0.1", 0))
    listener.listen(socket.SOMAXCONN)
    return listener


def wait_ready(url: str, server, timeout_seconds: int = 100) -> None:
    deadline = time.monotonic() + timeout_seconds
    while time.monotonic() < deadline and not server.should_exit:
        try:
            with urllib.request.urlopen(url + "/api/health", timeout=1.5) as response:
                info = json.load(response)
            if info.get("status") == "ok" and info.get("desktop") is True:
                return
        except (urllib.error.URLError, TimeoutError, ValueError, OSError):
            pass
        time.sleep(0.25)
    raise RuntimeError("The bundled scientific engine did not start correctly.")


def open_workspace(url: str) -> None:
    webbrowser.open(url, new=1)


def native_control_window(url: str, server, server_thread: threading.Thread) -> None:
    """The scientific interface is the browser; this small native window only
    manages application lifetime and lets users stop the local engine."""
    try:
        import tkinter as tk
    except ImportError:
        # Some minimal Linux distributions lack Tk. Their executable still
        # runs the UI in the browser until terminated by the operating system.
        while server_thread.is_alive():
            server_thread.join(timeout=0.5)
        return

    language = (locale.getlocale()[0] or "").lower()
    french = language.startswith("fr")
    root = tk.Tk()
    root.title("NeuroCanvas · Local Engine")
    root.geometry("480x268")
    root.minsize(420, 238)
    root.configure(background="#111827")

    colors = {"background": "#111827", "foreground": "#e8efff",
              "muted": "#a7b9d1", "accent": "#66cde9"}

    def stop():
        server.should_exit = True
        root.destroy()

    root.protocol("WM_DELETE_WINDOW", stop)
    container = tk.Frame(root, bg=colors["background"], padx=24, pady=22)
    container.pack(fill="both", expand=True)
    tk.Label(container, text="NeuroCanvas", bg=colors["background"],
             fg=colors["foreground"], font=("Arial", 22, "bold"),
             anchor="w").pack(fill="x")
    tk.Label(container, text=("MOTEUR PYTHON LOCAL" if french else "LOCAL PYTHON ENGINE"),
             bg=colors["background"], fg=colors["accent"],
             font=("Arial", 10, "bold"), anchor="w").pack(fill="x", pady=(5, 14))
    explanation = (
        "Toutes les analyses se font depuis NeuroCanvas dans votre navigateur.\n"
        "Les fichiers restent sur cet ordinateur."
        if french else
        "Explore and analyze signals in the NeuroCanvas browser interface.\n"
        "Your recordings stay on this computer."
    )
    tk.Label(container, text=explanation, bg=colors["background"],
             fg=colors["muted"], justify="left", wraplength=415,
             font=("Arial", 11), anchor="w").pack(fill="x")

    controls = tk.Frame(container, bg=colors["background"])
    controls.pack(fill="x", pady=(20, 0))

    def control(text: str, callback, bg: str, fg: str, padx: int):
        return tk.Button(controls, text=text, command=callback,
                         bg=bg, fg=fg, activebackground=bg, activeforeground=fg,
                         bd=0, relief="flat", padx=padx, pady=9,
                         font=("Arial", 10, "bold"), cursor="hand2")

    control("Ouvrir NeuroCanvas" if french else "Open NeuroCanvas",
            lambda: open_workspace(url), "#307992", "#ffffff", 15).pack(side="left")
    control("Arrêter" if french else "Stop engine",
            stop, "#293247", colors["foreground"], 15).pack(side="right")

    def watch_process():
        if not server_thread.is_alive():
            root.destroy()
        else:
            root.after(350, watch_process)
    root.after(350, watch_process)
    root.mainloop()


def run(argv: list[str] | None = None) -> int:
    # Frozen Windows scientific dependencies may spawn multiprocessing workers.
    # This must run before heavy scientific imports to avoid recursive GUI launch.
    multiprocessing.freeze_support()
    diagnostic("run-entered")
    import argparse
    parser = argparse.ArgumentParser(description="NeuroCanvas all-in-one offline workspace")
    parser.add_argument("--self-test", action="store_true",
                        help="Verify bundled FastAPI, scientific dependencies, demo and web assets.")
    parser.add_argument("--no-browser", action="store_true",
                        help="Do not launch a system browser (developer use).")
    args = parser.parse_args(argv)
    diagnostic("parsed-arguments selftest=" + str(args.self_test))

    dist = interface_directory()
    if not (dist / "index.html").is_file() or not (dist / "assets").is_dir():
        raise FileNotFoundError(
            "NeuroCanvas interface assets missing. Install the packaged release "
            "or run 'npm run build' in the frontend folder."
        )

    # Must be set before imports from main/engine/access. Never use public mode.
    os.environ["NEUROCANVAS_ENGINE_MODE"] = "local"
    os.environ["NEUROCANVAS_DESKTOP"] = "1"

    if sys.platform == "win32":
        # Uvicorn on a Windows desktop must accept prebound sockets from a
        # background thread. The Proactor loop can leave a port in LISTENING
        # state without handling incoming requests. Use Selector for this local
        # single-client server (no subprocesses are launched).
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
        diagnostic("windows-selector-event-loop")
        # A PyInstaller --windowed executable has no attached console, so
        # stdout/stderr may be None and log handlers can fail to initialize.
        for stream in ("stdout", "stderr"):
            if getattr(sys, stream) is None:
                handle = open(os.devnull, "w", encoding="utf-8")
                _LOG_STREAMS.append(handle)
                setattr(sys, stream, handle)
        diagnostic("windows-headless-streams-configured")
    diagnostic("importing-uvicorn-main")
    import uvicorn
    from main import app
    from desktop_app import configure_desktop_app
    diagnostic("scientific-api-imported")

    diagnostic("selecting-loopback-port")
    listener = select_free_port()
    port = listener.getsockname()[1]
    diagnostic("loopback-port-bound")
    url = f"http://127.0.0.1:{port}"

    server = uvicorn.Server(uvicorn.Config(
        app, host="127.0.0.1", port=port, loop="asyncio", http="h11",
        lifespan="on", access_log=False, log_level="warning",
        timeout_keep_alive=5, workers=1,
    ))
    configure_desktop_app(app, dist, port, lambda: setattr(server, "should_exit", True))
    diagnostic("desktop-app-configured")
    worker = threading.Thread(target=lambda: server.run(sockets=[listener]),
                              name="neurocanvas-local-engine", daemon=True)
    try:
        worker.start()
        diagnostic("server-worker-started")
        wait_ready(url, server)
        diagnostic("http-health-ready")
        if args.self_test:
            # Exercise the actual packed API over HTTP rather than mocking it.
            diagnostic("selftest-running-demo")
            request = urllib.request.Request(url + "/api/demo", method="POST")
            with urllib.request.urlopen(request, timeout=30) as reply:
                demo = json.load(reply)
            diagnostic("selftest-demo-ready")
            with urllib.request.urlopen(url + "/api/sessions/" +
                                        demo["session_id"], timeout=30) as reply:
                metadata = json.load(reply)
            diagnostic("selftest-metadata-ready")
            with urllib.request.urlopen(url + "/", timeout=15) as reply:
                index = reply.read()
            diagnostic("selftest-interface-ready")
            if not (metadata.get("channels") and b"NeuroCanvas" in index):
                raise RuntimeError("Bundled frontend/API verification failed.")
            print(json.dumps({"ok": True, "mode": "local", "gui": "browser",
                              "channels": len(metadata["channels"]),
                              "bundled_frontend": True}), flush=True)
            diagnostic("selftest-success")
            return 0
        if not args.no_browser:
            open_workspace(url)
        native_control_window(url, server, worker)
        return 0
    finally:
        diagnostic("shutdown-entered")
        server.should_exit = True
        worker.join(timeout=12)
        listener.close()
        diagnostic("shutdown-completed")


def main() -> None:
    try:
        raise SystemExit(run())
    except Exception as exc:
        # No raw recording content is sent anywhere. The message is local.
        message = f"NeuroCanvas could not start: {exc}"
        print(message, file=sys.stderr)
        # A CI self-test or headless run must never display a modal error
        # dialog: that would hang automation instead of reporting the failure.
        if "--self-test" not in sys.argv and "--no-browser" not in sys.argv:
            try:
                import tkinter.messagebox as messagebox
                messagebox.showerror("NeuroCanvas", message)
            except Exception:
                pass
        raise SystemExit(1)


if __name__ == "__main__":
    main()
