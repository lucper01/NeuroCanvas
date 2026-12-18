"""Install, verify, and launch the NeuroCanvas source workspace locally.

No cloud account, git push, GitHub Actions, or hosting step is involved.
The setup command needs access to Python and npm dependency registries.
Start and check use only the installed virtual environment and built assets.
"""
from __future__ import annotations

import argparse
import os
from pathlib import Path
import shutil
import subprocess
import sys
import venv

ROOT = Path(__file__).resolve().parents[1]
ENV_DIR = ROOT / ".venv"
FRONTEND = ROOT / "frontend"
BACKEND = ROOT / "backend"


def python_executable() -> Path:
    return ENV_DIR / ("Scripts/python.exe" if os.name == "nt" else "bin/python")


def run_command(command: list[str], cwd: Path, env: dict | None = None) -> None:
    subprocess.run(command, cwd=cwd, env=env, check=True)


def setup() -> None:
    if sys.version_info[:2] not in {(3, 11), (3, 12)}:
        raise RuntimeError("Use Python 3.11 (recommended) or 3.12 for the source setup.")
    npm = shutil.which("npm.cmd" if os.name == "nt" else "npm")
    if npm is None:
        raise RuntimeError("Install Node.js 22 LTS (or compatible) before running setup.")
    if not python_executable().is_file():
        venv.EnvBuilder(with_pip=True).create(ENV_DIR)
    python = str(python_executable())
    run_command([python, "-m", "pip", "install", "-r", str(BACKEND / "requirements.txt")], ROOT)
    local_env = os.environ.copy()
    local_env.pop("GITHUB_PAGES", None)
    local_env.pop("VITE_NEUROCANVAS_ENGINE_URL", None)
    # npm.cmd executes directly on Windows; command arguments are fixed constants.
    run_command([npm, "install", "--no-audit", "--no-fund"], FRONTEND, local_env)
    run_command([npm, "run", "build"], FRONTEND, local_env)
    print("Setup complete. Run: python scripts/local_workspace.py check")


def run_launcher(action: str, no_browser: bool) -> None:
    python = python_executable()
    if not python.is_file() or not (FRONTEND / "dist" / "index.html").is_file():
        raise RuntimeError("Local environment or interface missing. Run setup first.")
    command = [str(python), str(BACKEND / "launcher.py")]
    if action == "check":
        command.append("--self-test")
    elif no_browser:
        command.append("--no-browser")
    run_command(command, ROOT)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["setup", "check", "start"])
    parser.add_argument("--no-browser", action="store_true", help="Start in terminal-only mode.")
    args = parser.parse_args()
    if args.no_browser and args.action != "start":
        parser.error("--no-browser is only valid with start.")
    try:
        if args.action == "setup":
            setup()
        else:
            run_launcher(args.action, args.no_browser)
    except KeyboardInterrupt:
        return 130
    except (RuntimeError, OSError, subprocess.CalledProcessError) as exc:
        print(f"NeuroCanvas: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
