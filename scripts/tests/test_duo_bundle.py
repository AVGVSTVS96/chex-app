"""Run the real peek/build/shoot paths against a tiny checkout, without Expo or the Mac."""
import os
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
import unittest

ROOT = Path(__file__).resolve().parents[2]


class DuoBundle(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.home = Path(temp.name)
        self.repo = self.home / "app"
        self.env = dict(os.environ, CHEX_APP_HOME=str(self.home), HOME=str(self.home),
                        METRO="0", MINIFY="false", LANE="2", POSES="open-up", APPEARANCES="dark",
                        CHEX="kept", ANSWERS="", COLD="", NO_SHEET="0")
        (self.home / "release").mkdir()
        (self.home / "release/.env.local").write_text(
            "EXPO_PUBLIC_CHEX_URL=https://real.invalid\nEXPO_PUBLIC_CHEX_TOKEN=real-token\n")
        (self.repo / "src/chex").mkdir(parents=True)
        (self.repo / "src/chex/peek.ts").touch()
        (self.repo / "uitests").mkdir()
        scripts = self.repo / "scripts"
        scripts.mkdir()
        (scripts / "duo-states").write_text("# states\n\nchat /chat\n")
        for name in ("duo", "duo-source.sh", "duo_check.py", "release.sh"):
            shutil.copy(ROOT / "scripts" / name, scripts)
        for name in ("devicehub.c", "duo-chex.mjs", "duo-channels.json", "duo-media.jpg"):
            (scripts / name).touch()
        with (scripts / "release.sh").open("a") as script:
            script.write("""
runtime_version() { echo runtime; }
install_modules() { :; }
ssh() {
  case $* in *" mac shoot "*|*" mac tap "*) cat >"$home/commands" ;; esac
}
rsync() {
  case $2 in
    *:*/shots/)
      for shot in ${CAPTURES:-open-up-home-dark}; do
        echo "capture" >"$3/$shot.png"
      done ;;
  esac
}
montage() { echo "$@" >"${!#}"; }
npx() {
  echo export >>"$home/exports"
  while [ "$1" != --bundle-output ]; do shift; done
  echo "$EXPO_PUBLIC_CHEX_URL" >"$2"
  if [ -n "${EDIT_DURING_EXPORT:-}" ]; then echo edit >>src/chex/peek.ts; fi
}
""")
        self.git("init", "-q")
        self.commit()

    def git(self, *args):
        subprocess.run(["git", *args], cwd=self.repo, env=self.env, check=True)

    def commit(self):
        self.git("add", ".")
        self.git("-c", "user.name=Test", "-c", "user.email=test@example.invalid",
                 "commit", "--no-gpg-sign", "-qm", "test")

    def duo(self, *args, success=True, **env):
        result = subprocess.run(["scripts/duo", *args], cwd=self.repo, env=self.env | env,
                                capture_output=True, text=True, timeout=10)
        self.assertEqual(result.returncode == 0, success, result.stderr)
        return len((self.home / "exports").read_text().splitlines())

    def test_focused_checks_reuse_only_complete_matching_evidence(self):
        scripts = self.repo / "scripts"
        (scripts / "duo-retry-taps").write_text("shoot sent\n")
        (scripts / "duo-retry.json").write_text("{}")
        (self.repo / "src/live").mkdir()
        (self.repo / "src/live/outbox.ts").write_text("send")
        self.commit()
        args = ["check", "--base", "HEAD^"]
        capture = "open-up-sent-dark"
        self.duo(*args, CAPTURES=capture)
        receipt = next((self.home / "checks").glob("*/passed"))
        (self.repo / "README.md").write_text("new docs")
        self.commit()
        args = ["check", "--base", "HEAD~2"]
        self.duo(*args, CAPTURES="missing")
        next(receipt.parent.rglob("*.png")).unlink()
        self.duo(*args, CAPTURES="missing", success=False)
        self.assertFalse(receipt.exists())
        self.duo(*args, CAPTURES=capture)
        self.duo(*args, "--fresh", CAPTURES="missing", success=False)
        self.duo(*args, CAPTURES=capture)
        (self.repo / "package-lock.json").write_text("{}")
        self.commit()
        self.duo("check", "--base", "HEAD~3", CAPTURES="missing", success=False)

    def test_plan_does_not_need_a_mac_or_create_evidence(self):
        (self.repo / "modules/sidebar").mkdir(parents=True)
        (self.repo / "modules/sidebar/index.ts").touch()
        (self.repo / "scripts/duo-sidebar-taps").write_text("shoot chat\n")
        self.commit()
        plan = subprocess.check_output(["scripts/duo", "check", "--plan", "--base", "HEAD^"],
                                       cwd=self.repo, env=self.env, text=True)
        self.assertIn("duo-sidebar-taps", plan)
        self.assertNotIn("duo-calls-taps", plan)
        self.assertFalse((self.home / "checks").exists())

    def test_dirty_then_committed_then_minified(self):
        self.assertEqual(self.duo("build", "HEAD"), 1)
        self.assertEqual(self.duo("peek"), 1)
        self.assertIn("127.0.0.1:8801", (self.home / "js-2/main.jsbundle").read_text())
        route = self.repo / "src/route with spaces.ts"
        route.write_text("a")
        self.assertEqual(self.duo("peek"), 2)
        route.write_text("b")
        self.assertEqual(self.duo("peek"), 3)
        self.assertEqual(self.duo("build", "HEAD"), 3)
        self.commit()
        self.assertEqual(self.duo("build", "HEAD"), 3)
        self.assertEqual(self.duo("build", "HEAD", MINIFY="1"), 4)
        route.rename(self.repo / "src/renamed.ts")
        self.assertEqual(self.duo("peek"), 5)
        (self.repo / "src/renamed.ts").unlink()
        self.assertEqual(self.duo("peek"), 5)

    def test_config_modules_and_dependency_changes_invalidate(self):
        self.assertEqual(self.duo("peek"), 1)
        for count, name in enumerate(("metro.config.js", "modules/test/index.ts",
                                      "patches/example.patch", "package-lock.json"), 2):
            path = self.repo / name
            path.parent.mkdir(exist_ok=True, parents=True)
            path.write_text("changed")
            self.assertEqual(self.duo("peek"), count, name)

    def test_no_reuse_after_an_edit_during_export(self):
        self.assertEqual(self.duo("peek", EDIT_DURING_EXPORT="1", success=False), 1)
        self.assertEqual(self.duo("build", "HEAD"), 2)

    def test_custom_and_scoped_shoots_never_skip_the_full_matrix_or_cold_rerun(self):
        custom = self.home / "custom"
        custom.write_text("settings /settings\n")
        self.duo("shoot", "HEAD", custom, CAPTURES="open-up-settings-dark")
        self.duo("shoot", "HEAD", CAPTURES="open-up-chat-dark")
        out = next((self.home / "shots").glob("*/kept"))
        self.assertTrue((out / "open-up-chat-dark.png").is_file())
        self.assertNotIn("settings", (out / "sheet-open-up.png").read_text())
        (out / "done").touch()
        self.duo("batch", "HEAD", "shoot", POSES="cover-up open-up", APPEARANCES="dark light",
                 CAPTURES="cover-up-chat-dark cover-up-chat-light open-up-chat-dark open-up-chat-light")
        self.assertTrue((out / "cover-up-chat-light.png").is_file())
        self.duo("shoot", "HEAD", COLD="1", CAPTURES="open-up-chat-dark")
        self.assertEqual((self.home / "commands").read_text(), "launch /chat\nshoot chat\n")
        self.assertFalse((out / "done").exists())

    def test_old_files_cannot_cover_a_missing_shot(self):
        self.duo("shoot", "HEAD", CAPTURES="open-up-chat-dark")
        out = next((self.home / "shots").glob("*/kept"))
        self.duo("shoot", "HEAD", CAPTURES="open-up-other-dark", NO_SHEET="1", success=False)
        self.assertFalse((out / "open-up-chat-dark.png").exists())
        self.assertFalse((out / "sheet-open-up.png").exists())
        self.assertIn("open-up-chat-dark.png", (out / "notes.txt").read_text())
