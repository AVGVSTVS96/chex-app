"""Exercise Swift code without an iOS host."""
from pathlib import Path
import subprocess
import tempfile
import unittest


class Swift(unittest.TestCase):
    def test_siri(self):
        self.run_swift("plugins/siri/SiriTask.swift", "tests/SiriTaskTests.swift")

    def test_placement(self):
        self.run_swift("modules/pages/ios/PageLayout.swift", "tests/Pages.swift")

    def test_reply_center(self):
        self.run_swift("modules/rows/ios/ReplyCenter.swift", "tests/ReplyCenterTests.swift")

    def run_swift(self, source, test):
        repo = Path(__file__).resolve().parents[2]
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "test"
            subprocess.run([
                "swiftc", repo / source, repo / test, "-o", binary,
            ], check=True)
            subprocess.run([binary], check=True)
