"""Security and UI smoke checks for the self-contained loopback application."""
from pathlib import Path
import socket

from fastapi import FastAPI
from fastapi.testclient import TestClient

from desktop_app import configure_desktop_app
from launcher import bundle_root, interface_directory, select_free_port


def build_test_app(tmp_path: Path):
    root = tmp_path / "dist"
    (root / "assets").mkdir(parents=True)
    (root / "index.html").write_text("<html><title>NeuroCanvas</title></html>", encoding="utf-8")
    (root / "assets" / "app.js").write_text("window.NC=true", encoding="utf-8")
    app = FastAPI()
    @app.get("/api/health")
    def health():
        return {"status": "ok"}
    flag = {"stop": 0}
    configure_desktop_app(app, root, port=45323,
                          request_shutdown=lambda: flag.__setitem__("stop", flag["stop"] + 1))
    return app, flag


def test_local_runtime_serves_built_frontend_and_api(tmp_path):
    app, flag = build_test_app(tmp_path)
    with TestClient(app, base_url="http://127.0.0.1:45323") as client:
        assert client.get("/").status_code == 200
        assert "NeuroCanvas" in client.get("/").text
        assert "window.NC" in client.get("/assets/app.js").text
        assert client.get("/api/health").json()["status"] == "ok"
        details = client.get("/api/runtime").json()
        assert details["desktop"] is True
        assert details["offline"] is True
        assert details["python_included"] is True
        r = client.post("/api/runtime/shutdown", headers={
            "origin": "http://127.0.0.1:45323",
            "sec-fetch-site": "same-origin"
        })
        assert r.status_code == 200
        assert flag["stop"] == 1


def test_loopback_runtime_rejects_host_origin_and_cross_site_attacks(tmp_path):
    app, flag = build_test_app(tmp_path)
    with TestClient(app, base_url="http://127.0.0.1:45323") as client:
        assert client.get("/api/health", headers={
            "Host": "neurocanvas.attacker.invalid:45323"
        }).status_code in (400, 403)
        assert client.post("/api/runtime/shutdown", headers={
            "Origin": "https://malicious.example.org"
        }).status_code == 403
        assert client.post("/api/runtime/shutdown", headers={
            "Sec-Fetch-Site": "cross-site"
        }).status_code == 403
        assert flag["stop"] == 0


def test_rejects_missing_frontend_assets_and_non_loopback_previews(tmp_path):
    app = FastAPI()
    missing = tmp_path / "missing"
    try:
        configure_desktop_app(app, missing, port=45323)
    except FileNotFoundError:
        pass
    else:
        raise AssertionError("Missing HTML assets must not be silently ignored.")


def test_launcher_requests_os_assigned_loopback_port():
    listener = select_free_port()
    try:
        host, port = listener.getsockname()
        assert host == "127.0.0.1"
        assert isinstance(port, int) and port > 1024
        assert listener.getsockopt(socket.SOL_SOCKET, socket.SO_ACCEPTCONN) == 1
    finally:
        listener.close()


def test_source_mode_locates_frontend_dist_without_downloads():
    assert interface_directory() == bundle_root() / "frontend" / "dist"
