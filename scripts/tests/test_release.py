import json
import os
from pathlib import Path
import plistlib
import subprocess
from tempfile import TemporaryDirectory
import unittest
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[2]
BUNDLE = json.loads((ROOT / "app.json").read_text())["expo"]["ios"]["bundleIdentifier"]


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.home = Path(temp.name)
        self.env = dict(os.environ, HOME=str(self.home), CHEX_APP_HOME=str(self.home))
        self.link = self.home / "updates/install"
        for version, directory in [(807, self.link), (804, self.link / "previous")]:
            directory.mkdir(parents=True)
            runtime = f"runtime{version}"
            (directory / "latest.json").write_text(json.dumps({"version": version, "runtime": runtime}))
            for name in ["index.html", "manifest.plist"]:
                (directory / name).write_text(str(version))
            with ZipFile(self.link / f"chex-{version}.ipa", "w") as ipa:
                info = {"CFBundleIdentifier": BUNDLE, "CFBundleVersion": str(version)}
                ipa.writestr("Payload/chex.app/Info.plist", plistlib.dumps(info))
                ipa.writestr("Payload/chex.app/EXUpdates.bundle/fingerprint", runtime)
                ipa.writestr("Payload/chex.app/EXUpdates.bundle/app.manifest", json.dumps({
                    "id": f"embedded-{version}", "commitTime": 1797068521978,
                }))
        self.hangar = self.home / "Developer/hangar/bin/hangar"
        self.hangar.parent.mkdir(parents=True)
        self.hangar.write_text("""#!/bin/sh
set -eu
test "$1" = rollback && test "$3" = --to || exit 1
echo "$4" > "$HOME/target"
test ! -f "$HOME/interrupted"
""")
        self.hangar.chmod(0o755)

    def rollback(self, expected=0):
        result = subprocess.run([ROOT / "scripts/rollback", "native"], env=self.env,
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, expected, result.stderr)
        return json.loads((self.link / "latest.json").read_text())["version"]

    def status(self, created_at, build=807, update="embedded-807"):
        updates = self.home / "updates"
        runtime = updates / "ios/runtime807"
        runtime.mkdir(parents=True, exist_ok=True)
        (runtime / "manifest.json").write_text(json.dumps({"id": "ota", "createdAt": created_at}))
        (updates / "iphone.json").write_text(json.dumps({
            "build": build, "update": update, "at": "2026-12-12T11:43:30.446Z",
        }))
        return subprocess.check_output([ROOT / "scripts/ship-status"], env=self.env, text=True)

    def test_embedded_bundle_is_current_until_a_newer_ota(self):
        status = self.status("2026-12-12T09:41:33.543Z")
        self.assertIn("current (embedded)", status)
        self.assertIn("no app report yet", status)
        self.assertIn("current (embedded)", self.status("2026-12-12T09:42:01.978Z"))
        later = "2026-12-12T09:42:01.979Z"
        self.assertIn("embedded, newer OTA available", self.status(later))
        self.assertIn("current (OTA)", self.status(later, update="ota"))

    def test_matching_ota_still_requires_the_linked_build(self):
        status = self.status("2026-12-12T09:45:00.000Z", build=804, update="ota")
        self.assertIn("different build, install 807", status)

    def test_unverified_bundle_is_never_called_current(self):
        earlier = "2026-12-12T09:41:33.543Z"
        self.assertIn("unrecognized update", self.status(earlier, update="unknown"))
        (self.link / "chex-807.ipa").unlink()
        self.assertIn("unverified", self.status(earlier))

    def test_hangar_failure_then_retry_does_not_toggle_twice(self):
        fail = self.home / "interrupted"
        fail.touch()
        self.assertEqual(self.rollback(1), 807)
        self.assertEqual((self.home / "target").read_text().strip(), "804")
        self.assertEqual((self.link / "index.html").read_text(), "807")
        fail.unlink()
        self.assertEqual(self.rollback(), 804)
        self.assertEqual((self.link / "manifest.plist").read_text(), "804")
        self.assertEqual(self.rollback(), 807)

    def test_wrong_ipa_never_reaches_hangar(self):
        (self.link / "chex-804.ipa").write_bytes((self.link / "chex-807.ipa").read_bytes())
        self.assertEqual(self.rollback(1), 807)
        self.assertFalse((self.home / "target").exists())

    def test_an_older_ancestor_is_not_a_request_to_ship_current_main(self):
        repo = self.home / "release"
        subprocess.run(["git", "init", "-q", "-b", "main", repo], check=True)
        for name in ("first", "second"):
            subprocess.run(["git", "-C", repo, "-c", "user.name=Test", "-c",
                            "user.email=test@example.invalid", "commit", "--allow-empty",
                            "--no-gpg-sign", "-qm", name], check=True)
        subprocess.run(["git", "-C", repo, "remote", "add", "origin", str(repo)], check=True)
        result = subprocess.run([ROOT / "scripts/ship", "HEAD~1"], env=self.env,
                                capture_output=True, text=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("refusing to publish a different commit", result.stderr)

    def test_failure_stops_shipping_and_unknown_base_requires_all_suites(self):
        repo = self.home / "release"
        subprocess.run(["git", "init", "-q", "-b", "main", repo], check=True)
        subprocess.run(["git", "-C", repo, "remote", "add", "origin", str(repo)], check=True)
        (repo / "scripts").mkdir()
        (repo / ".env.local").touch()
        (repo / "package-lock.json").write_text("{}")
        for file, body in [
            (repo / "scripts/duo", 'echo "$@" > "$HOME/checked"; exit 17'),
            (self.home / "npm", "mkdir -p node_modules"),
            (self.home / "node", "echo '" + json.dumps({"runtimeVersion": "a" * 40}) + "'"),
        ]:
            file.write_text("#!/bin/sh\n" + body + "\n")
            file.chmod(0o755)
        subprocess.run(["git", "-C", repo, "add", "."], check=True)
        subprocess.run(["git", "-C", repo, "-c", "user.name=Test", "-c", "user.email=test@example.invalid",
                        "commit", "--no-gpg-sign", "-qm", "app"], check=True)
        commit = subprocess.check_output(["git", "-C", repo, "rev-parse", "HEAD"], text=True).strip()
        self.env["PATH"] = str(self.home) + os.pathsep + self.env["PATH"]
        for base, expected in [("", "check --all"), ("missing", "check --all"), (commit, "check --base " + commit)]:
            (self.home / "published.json").write_text(json.dumps({"commit": base}))
            result = subprocess.run([ROOT / "scripts/ship", commit], env=self.env, capture_output=True, text=True)
            self.assertEqual(result.returncode, 17, result.stderr)
            self.assertEqual((self.home / "checked").read_text().strip(), expected)
            self.assertFalse((self.home / "target").exists())
