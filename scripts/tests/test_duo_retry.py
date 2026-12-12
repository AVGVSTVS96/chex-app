"""Exercise the simulator stand-in over its actual loopback HTTPS routes."""
from concurrent.futures import ThreadPoolExecutor, TimeoutError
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


class RetryTest(unittest.TestCase):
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
        server = subprocess.Popen(["node", SCRIPTS / "duo-chex.mjs"], env=dict(
            os.environ, DUO_CHEX_PORT=str(self.port), DUO_CHEX_TLS=temp.name, DUO_CHEX_REPLAY="1",
            DUO_CHEX_ALSO=str(SCRIPTS / "duo-retry.json"), DUO_CHEX_ANSWERS=str(Path(temp.name) / "unused"),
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

    def test_only_retrying_the_same_send_delivers_a_new_version(self):
        reader = ThreadPoolExecutor(max_workers=1)
        self.addCleanup(reader.shutdown)
        for early in [True, False]:
            with self.subTest(poll_before_send=early):
                chat = json.load(self.request(CHAT).getresponse())
                self.assertEqual(chat["version"], 1)
                poll = reader.submit(self.request(CHAT + "?after=1").getresponse) if early else None
                send = {"text": "Tulips", "key": "app-1"}
                self.assertEqual(self.request(CHAT, send).getresponse().status, 503)
                for changed in ({"key": "app-2"}, {"text": "Roses"}):
                    self.assertEqual(self.request(CHAT, send | changed).getresponse().status, 400)
                if poll:
                    with self.assertRaises(TimeoutError):
                        poll.result(timeout=0.1)
                self.assertEqual(self.request(CHAT, send).getresponse().status, 204)
                next_chat = json.load(poll.result() if poll else self.request(CHAT + "?after=1").getresponse())
                self.assertEqual(next_chat["version"], 2)
                self.assertEqual(next_chat["turns"], chat["turns"] + [
                    {"from": "me", "text": "Tulips"}, {"from": "chex", "text": "Ordered a dozen tulips."},
                ])

        self.request("/__peek/reset", {"also": ""}).getresponse().read()
        self.assertEqual(self.request(CHAT, send).getresponse().status, 204)
