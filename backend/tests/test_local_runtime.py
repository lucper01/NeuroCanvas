"""Regression tests for local lifecycle and actual SciPy signal preview.

Run even without the optional MNE/NeuroKit2 libraries: this suite does not
exercise their health check or advanced algorithms.
"""
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from desktop_app import configure_desktop_app
from launcher import select_free_port, wait_for_shutdown
from main import app


class LocalRuntimeTests(unittest.TestCase):
    def test_preferred_port_fallback_and_reuse(self):
        first = select_free_port(0)
        preferred = first.getsockname()[1]
        try:
            fallback = select_free_port(preferred)
            try:
                self.assertEqual(fallback.getsockname()[0], "127.0.0.1")
                self.assertNotEqual(fallback.getsockname()[1], preferred)
            finally:
                fallback.close()
        finally:
            first.close()
        second = select_free_port(preferred)
        try:
            self.assertEqual(second.getsockname(), ("127.0.0.1", preferred))
        finally:
            second.close()

    def test_shutdown_wait_handles_stopped_worker(self):
        with patch("threading.Thread.is_alive", return_value=False):
            import threading
            wait_for_shutdown(threading.Thread())

    def test_real_demo_viewport_and_spectral_peak(self):
        # Actual backend with a minimal temporary HTML file (not a React build).
        # Test code must not permanently mount or modify the global service:
        # run API requests on it directly, then exercise the separate shell.
        from fastapi import FastAPI
        with tempfile.TemporaryDirectory() as directory:
            dist = Path(directory)
            (dist / "assets").mkdir()
            (dist / "index.html").write_text("<html>NeuroCanvas</html>", encoding="utf-8")
            shell = FastAPI()
            configure_desktop_app(shell, dist, port=8765)
            with TestClient(shell, base_url="http://127.0.0.1:8765") as client:
                self.assertIn("NeuroCanvas", client.get("/").text)
                self.assertEqual(client.get("/api/runtime").status_code, 200)
                self.assertEqual(client.get("/api/runtime", headers={
                    "Origin": "https://foreign.example"
                }).status_code, 403)
        with TestClient(app) as client:
            response = client.post("/api/demo")
            self.assertEqual(response.status_code, 200, response.text)
            demo = response.json()
            session = "/api/sessions/" + demo["session_id"]
            try:
                self.assertEqual(demo["samples"], 10000)
                self.assertEqual(demo["sfreq"], 250)
                view = client.post(session + "/viewport", json={
                    "channels": ["EEG Fz"], "duration": 8
                })
                self.assertEqual(view.status_code, 200, view.text)
                self.assertGreater(len(view.json()["traces"][0]["y"]), 100)
                response = client.get(session + "/psd", params={"channel": "EEG Fz", "duration": 8})
                self.assertEqual(response.status_code, 200, response.text)
                data = response.json()
                power, frequencies = data["psd"], data["frequency"]
                self.assertEqual(len(frequencies), len(power))
                peak = frequencies[max(range(len(power)), key=power.__getitem__)]
                self.assertAlmostEqual(peak, 10.0, delta=1.0)
            finally:
                client.delete(session)


if __name__ == "__main__":
    unittest.main()
