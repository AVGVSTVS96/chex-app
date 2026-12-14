"""Exercise the simulator stand-in over its actual loopback HTTPS routes."""
from http.client import HTTPSConnection
import json
import os
from pathlib import Path
import socket
import ssl
import subprocess
from tempfile import TemporaryDirectory
import time
import unittest

SCRIPTS = Path(__file__).resolve().parents[1]
CHAT = "/channels/ch_general/chat"


class ReplayTest(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        cert = Path(temp.name) / "cert.pem"
        subprocess.run([
            "openssl", "req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:P-256",
            "-nodes", "-keyout", Path(temp.name) / "key.pem", "-out", cert, "-subj", "/CN=localhost",
            "-addext", "subjectAltName=IP:127.0.0.1",
        ], check=True, stderr=subprocess.DEVNULL)
        self.context = ssl.create_default_context(cafile=str(cert))
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            self.port = sock.getsockname()[1]
        saved = Path(temp.name) / "answers.json"
        saved.write_text(json.dumps({"/stale": '{"old":true}'}))
        server = subprocess.Popen(["node", SCRIPTS / "duo-chex.mjs"], env=dict(
            os.environ, DUO_CHEX_PORT=str(self.port), DUO_CHEX_TLS=temp.name, DUO_CHEX_REPLAY="1",
            DUO_CHEX_ALSO=str(SCRIPTS / "duo-sessions.json"), DUO_CHEX_ANSWERS=str(saved),
        ))
        self.addCleanup(server.wait)
        self.addCleanup(server.terminate)
        deadline = time.monotonic() + 5
        while True:
            try:
                self.request("/__peek/ping").getresponse().read()
                return
            except ConnectionRefusedError:
                if server.poll() is not None or time.monotonic() > deadline:
                    raise
                time.sleep(0.02)

    def request(self, path, body=None):
        conn = HTTPSConnection("127.0.0.1", self.port, context=self.context, timeout=3)
        self.addCleanup(conn.close)
        if body is None:
            conn.request("GET", path)
        else:
            conn.request("POST", path, json.dumps(body))
        return conn

    def test_explicit_scenario_cannot_inherit_saved_reads_or_change_chat(self):
        self.assertEqual(self.request("/stale").getresponse().status, 404)
        self.assertEqual(self.request("/v2/tasks").getresponse().status, 200)
        before = json.load(self.request(CHAT).getresponse())
        response = self.request(CHAT, {"text": "Tulips", "key": "app-1"}).getresponse()
        self.assertEqual(response.status, 204)
        self.assertEqual(json.load(self.request(CHAT).getresponse()), before)
