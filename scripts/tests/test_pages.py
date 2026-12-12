"""Exercise the same placement function that SwiftUI uses without an iOS host."""
from pathlib import Path
import subprocess
import tempfile
import unittest


class Pages(unittest.TestCase):
    def test_placement(self):
        repo = Path(__file__).resolve().parents[2]
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "pages"
            subprocess.run([
                "swiftc", repo / "modules/pages/ios/PageLayout.swift",
                repo / "tests/Pages.swift", "-o", binary,
            ], check=True)
            subprocess.run([binary], check=True)
