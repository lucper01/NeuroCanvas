"""Serve the complete React workspace and Python API on a single loopback origin.

Only used by the downloaded standalone application. In development, FastAPI
continues to expose its API separately and Vite hosts the frontend.
"""
from __future__ import annotations

from pathlib import Path
from typing import Callable

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware


def configure_desktop_app(app: FastAPI, dist: Path, port: int,
                          request_shutdown: Callable[[], None] | None = None) -> FastAPI:
    """Attach the built UI after API routes and enforce strict loopback origins."""
    dist = Path(dist).resolve()
    if not (dist / "index.html").is_file() or not (dist / "assets").is_dir():
        raise FileNotFoundError(
            "NeuroCanvas desktop interface was not included in this package."
        )
    if not 0 < port <= 65535:
        raise ValueError("Invalid local port.")

    origin = f"http://127.0.0.1:{port}"
    app.state.desktop = True
    app.state.desktop_origin = origin

    # A hostile site must not be able to submit cross-origin requests that
    # read or mutate participants' in-memory analysis sessions.
    @app.middleware("http")
    async def enforce_desktop_origin(request: Request, call_next):
        if request.headers.get("host") != f"127.0.0.1:{port}":
            return JSONResponse(status_code=403, content={"detail": "Loopback host only."})
        sent_origin = request.headers.get("origin")
        fetch_site = request.headers.get("sec-fetch-site", "")
        if sent_origin and sent_origin != origin:
            return JSONResponse(status_code=403, content={"detail": "Foreign origin blocked."})
        if fetch_site and fetch_site not in {"same-origin", "none"}:
            return JSONResponse(status_code=403, content={"detail": "Cross-site access blocked."})
        return await call_next(request)

    # Defense in depth against DNS-rebinding host headers.
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1"])

    @app.get("/api/runtime")
    def runtime_details():
        return {
            "desktop": True,
            "offline": True,
            "python_included": True,
            "data_location": "local-memory",
            "server": "127.0.0.1",
            "notice": "No remote Python engine or cloud upload is required.",
        }

    @app.post("/api/runtime/shutdown")
    def shutdown_desktop():
        if request_shutdown is None:
            raise HTTPException(503, "Desktop lifecycle is not ready.")
        request_shutdown()
        return {"stopping": True}

    # Mount last: /api/... endpoints above take precedence over static files.
    app.mount("/", StaticFiles(directory=str(dist), html=True), name="neurocanvas-ui")
    return app
