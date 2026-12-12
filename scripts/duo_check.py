"""Run the relevant Duo journeys for the checked-out commit, reusing complete runs."""
import argparse
import fcntl
from hashlib import sha256
import os
from pathlib import Path
import shutil
import subprocess
import time


# These are the same fixtures used by the individual XCUITest scripts.
SUITES = {
    "sidebar": ("channels", ("modules/sidebar/", "src/screens/sidebar", "src/components/chat/sidebar")),
    "adaptive": ("sessions", ("modules/pages/", "modules/pose/", "src/screens/window", "src/screens/tab-page",
                              "src/screens/shell", "src/app/chat", "src/app/tasks", "src/components/tasks/")),
    "retry": ("retry", ("src/live/outbox", "src/live/chat", "src/hooks/use-sends", "src/chex/client",
                         "src/chex/api", "src/components/thread/", "scripts/duo-retry.json")),
    "calls": ("calls", ("src/call/", "src/calls/", "src/components/voice-settings", "src/live/calls")),
    "reply": ("channels", ("modules/rows/",)),
}


def select(paths):
    suites = {name for name, (_, prefixes) in SUITES.items() if any(
        path.startswith(prefixes) or path == f"scripts/duo-{name}-taps" for path in paths
    )}
    if any(path.startswith(("src/", "assets/", "modules/", "patches/", "plugins/"))
           or path in {"package.json", "package-lock.json", "app.json", "app.config.ts",
                       "metro.config.js", "scripts/duo", "scripts/duo-taps", "uitests/DuoTests.swift",
                       "scripts/duo-chex.mjs", "scripts/duo-sessions.json"} for path in paths):
        if not suites or "src/chex/peek.ts" in paths:
            suites.add("tabs")
    groups = {}
    for name in sorted(suites):
        fixture = "sessions" if name == "tabs" else SUITES[name][0]
        groups.setdefault(fixture, []).append("duo-taps" if name == "tabs" else f"duo-{name}-taps")
    return groups


def git(*args):
    return subprocess.check_output(["git", *args]).decode().strip()


def check(fixture, suites, args, head):
    answers = f"scripts/duo-{fixture}.json"
    files = ["src", "assets", "modules", "plugins", "patches", ":(top,glob)*.json", ":(top,glob)*.config.*", "uitests",
             "scripts/duo", "scripts/duo_check.py", "scripts/duo-source.sh", "scripts/release.sh",
             "scripts/devicehub.c", "scripts/duo-chex.mjs", "scripts/duo-channels.json",
             "scripts/duo-media.jpg", answers, *[f"scripts/{name}" for name in suites]]
    tree = git("ls-files", "--stage", "--", *files)
    envfile = Path(args.home) / "release/.env.local"
    if envfile.exists():
        tree += sha256(envfile.read_bytes()).hexdigest()
    key = sha256((tree + "\n" + answers).encode()).hexdigest()
    folder = Path(args.home) / "checks" / key
    passed = folder / "passed"
    label = ", ".join(suites) + f" ({answers}, open-up dark)"
    expected = [folder / "tap" / name / f"open-up-{line.split()[1]}-dark.png"
                for name in suites for line in Path("scripts", name).read_text().splitlines()
                if line.startswith("shoot ")]

    def complete():
        return bool(expected) and all(path.is_file() and path.stat().st_size > 0 for path in expected)

    def reusable():
        return not args.fresh and passed.is_file() and complete()

    if args.plan:
        print("reuse" if reusable() else "run", label)
        return
    folder.mkdir(parents=True, exist_ok=True)
    with (folder / "lock").open("w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        if reusable():
            print(f"reused {label} from {passed.read_text().strip()} · {folder}")
            return
        passed.unlink(missing_ok=True)
        if (folder / "tap").exists():
            shutil.rmtree(folder / "tap")
        env = dict(os.environ, DEVICE="duo", POSES="open-up", APPEARANCES="dark", CHEX="kept",
                   ANSWERS=answers, FAST_FAIL="1", NO_SHEET="1", DUO_CHECK_DIR=str(folder))
        print("checking", label, flush=True)
        start = time.monotonic()
        cmd = ["scripts/duo", "batch", head, *[f"tap:scripts/{name}" for name in suites]]
        result = subprocess.run(cmd, env=env)
        if result.returncode or not complete():
            notes = folder / "tap" / suites[0] / "notes.txt"
            if notes.exists():
                print(notes.read_text()[-1600:])
            raise SystemExit(f"Failed or incomplete: {label}. See {folder}")
        if git("rev-parse", "HEAD") != head or dirty():
            raise SystemExit("Checkout changed during the run. Run again.")
        passed.write_text(head + "\n")
        print(f"passed in {time.monotonic() - start:.1f}s · {folder}")


def dirty():
    return git("status", "--porcelain", "--", "scripts", "uitests", "src", "modules", "assets",
               "plugins", "patches", "*.json", "*.config.*")


def main():
    parser = argparse.ArgumentParser(prog="scripts/duo check", description=__doc__)
    parser.add_argument("--base", help="compare HEAD with this revision")
    parser.add_argument("--plan", action="store_true", help="show selections without running a simulator")
    parser.add_argument("--fresh", action="store_true", help="ignore prior passes")
    args = parser.parse_args()
    args.home = os.environ.get("CHEX_APP_HOME", Path.home() / ".local/share/chex-app")
    os.chdir(Path(__file__).resolve().parents[1])
    head = git("rev-parse", "HEAD")
    base = (git("rev-parse", "--verify", "--end-of-options", args.base + "^{commit}")
            if args.base else git("merge-base", "origin/main", head))
    if not args.base and head == base:
        base = head + "^"
    paths = git("diff", "--name-only", "--no-renames", base, head, "--").splitlines()
    print(f"Duo {git('rev-parse', '--short', base)}..{head[:8]} · {len(paths)} changed paths", flush=True)
    if dirty():
        if not args.plan:
            raise SystemExit("Commit app or harness edits before checking. Use scripts/duo peek for working changes.")
        print("Showing committed changes only.")
    groups = select(paths)
    if not groups:
        print("No app changes need simulator checks.")
    for fixture, suites in groups.items():
        check(fixture, suites, args, head)


if __name__ == "__main__":
    main()
