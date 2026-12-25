"""Run the relevant Duo journeys for the checked-out commit, reusing complete runs."""
import argparse
import fcntl
from hashlib import sha256
import os
from pathlib import Path
import shutil
import subprocess
import time


# Each group shares a backend and an XCUITest session.
SUITES = {
    "sidebar": ("channels", ("modules/sidebar/", "src/screens/sidebar", "src/components/chat/sidebar",
                             "src/hooks/use-sidebar", "src/live/sidebar", "src/motion")),
    "adaptive": ("sessions", ("modules/pages/", "modules/pose/", "src/screens/window",
                               "src/screens/shell", "src/app/chat", "src/app/tasks", "src/components/tasks/",
                               "src/live/task", "src/hooks/use-tasks", "src/hooks/use-thread")),
    "projects": ("projects", ("src/live/work", "src/live/channels", "src/live/task-", "src/live/history",
                               "src/live/thread", "src/components/thread/conversation", "modules/pages/ios/Conversation",
                               "src/components/thread/task-thread", "src/components/chat/general",
                               "src/hooks/use-channels", "src/app/tasks", "src/app/chat",
                               "src/app/+native-intent", "src/hooks/use-resume", "src/live/resume")),
    "drawer": ("channels", ("src/components/drawer/", "src/hooks/use-drawer", "src/live/drawer")),
    "tabs": ("sessions", ("src/app/_layout", "src/screens/tab-", "scripts/duo-taps")),
    "retry": ("local", ("scripts/duo-local.mjs", "scripts/duo-chex.mjs", "tests/worker.test.mjs",
                         "src/components/tasks/task-list", "src/hooks/use-draft", "src/live/drafts", "src/hooks/use-app-updates",
                         "src/hooks/composer-storage", "src/live/composer-storage", "modules/composer-store/",
                         "src/live/media", "src/hooks/use-media", "src/components/media/add-media",
                         "src/app/+native-intent", "src/hooks/use-resume", "src/live/resume",
                         "src/live/outbox", "src/live/chat", "src/hooks/use-sends", "src/chex/client",
                         "src/chex/api", "src/components/thread/", "src/components/chat/general",
                         "src/hooks/use-general", "src/live/general", "src/live/tasks.ts", "src/components/chat/lines")),
    "calls": ("calls", ("src/call/", "src/calls/", "src/components/voice-settings", "src/live/call", "src/live/session",
                        "src/hooks/use-call", "src/components/call-", "modules/voice-tone/")),
    "reading": ("reading", ("modules/markdown/", "modules/pages/ios/Conversation", "modules/rows/ios/Swipe",
                             "src/components/markdown", "src/components/thread/conversation",
                             "src/components/thread/messages")),
    "reply": ("channels", ("modules/rows/", "src/components/thread/quote", "src/components/thread/ask-card")),
}


def select(paths, all_suites=False):
    groups = {}
    unmatched = set(paths)
    for name, (fixture, prefixes) in SUITES.items():
        taps = "duo-taps" if name == "tabs" else f"duo-{name}-taps"
        triggers = (*prefixes, f"scripts/{taps}", f"scripts/duo-{fixture}.json")
        matched = [path for path in paths if path.startswith(triggers)]
        unmatched.difference_update(matched)
        if all_suites or matched:
            groups.setdefault(fixture, []).append(taps)
    # A change outside the known areas still gets a complete walk through the tabs.
    needs_tabs = any(path.startswith(("src/ui/", "src/chex/peek", "src/app/_layout"))
                     or path in {"app.json", "app.config.ts", "package.json", "package-lock.json"}
                     for path in paths)
    changed = any(path.startswith(("src/", "assets/", "modules/", "patches/", "plugins/", "uitests/"))
                  or path in {"metro.config.js", "scripts/duo", "scripts/duo-chex.mjs"} for path in unmatched)
    if needs_tabs or changed:
        tabs = groups.setdefault("sessions", [])
        if "duo-taps" not in tabs:
            tabs.append("duo-taps")
    return groups


def captures(script):
    for line in script.splitlines():
        for prefix in ("duo: ", "open-up: ", "open: "):
            line = line.removeprefix(prefix)
        if line.startswith(("shoot ", "snap ")):
            yield line.split()[1]


def git(*args):
    return subprocess.check_output(["git", *args]).decode().strip()


def worker_key():
    root = Path(os.environ.get("CHEX_ROOT", Path.home() / "Developer/chex"))
    if not (root / "packages/cloud/local.mjs").exists():
        return ""
    digest = sha256()
    paths = git("-C", str(root), "ls-files", "-co", "--exclude-standard", "--",
                "bun.lock", "package.json", "packages/cloud", "packages/connectors",
                "packages/protocol", "packages/runtime", "packages/prompts", "packages/voice")
    for name in sorted(paths.splitlines()):
        path = root / name
        if path.is_file():
            digest.update(name.encode() + b"\0" + sha256(path.read_bytes()).digest())
    return digest.hexdigest()


def check(fixture, suites, args, head):
    local = fixture == "local"
    answers = "" if local else f"scripts/duo-{fixture}.json"
    files = ["src", "assets", "modules", "plugins", "patches", ":(top,glob)*.json", ":(top,glob)*.config.*", "uitests",
             "scripts/duo", "scripts/duo_check.py", "scripts/duo-source.sh", "scripts/release.sh",
             "scripts/devicehub.c", "scripts/duo-chex.mjs", "scripts/duo-channels.json", "scripts/duo-sessions.json",
             "scripts/duo-media.jpg", *[f"scripts/{name}" for name in suites]]
    files.extend(["scripts/duo-local.mjs", "tests/worker.test.mjs"] if local else [answers])
    tree = git("ls-files", "--stage", "--", *files)
    if local:
        backend = worker_key()
        tree += backend
    envfile = Path(args.home) / "release/.env.local"
    if envfile.exists():
        tree += sha256(envfile.read_bytes()).hexdigest()
    key = sha256((tree + "\n" + answers).encode()).hexdigest()
    folder = Path(args.home) / "checks" / key
    passed = folder / "passed"
    label = ", ".join(suites) + f" ({answers or 'local Chex'}, open-up dark)"
    expected = [folder / "tap" / name / f"open-up-{shot}-dark.png"
                for name in suites for shot in captures(Path("scripts", name).read_text())]

    def complete():
        return bool(expected) and all(path.is_file() and path.stat().st_size > 0 for path in expected)

    def reusable():
        return not args.fresh and passed.is_file() and complete()

    if args.plan:
        print("reuse" if reusable() else "run", label)
        return
    if local:
        if not backend:
            raise SystemExit("Set CHEX_ROOT to a Chex checkout with packages/cloud/local.mjs and run bun install there.")
        subprocess.run(["npm", "run", "test:chex"], check=True)
    folder.mkdir(parents=True, exist_ok=True)
    with (folder / "lock").open("w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        if reusable():
            print(f"reused {label} from {passed.read_text().strip()} · {folder}")
            return
        passed.unlink(missing_ok=True)
        if (folder / "tap").exists():
            shutil.rmtree(folder / "tap")
        # A developer's one-off flags must not change what a release pass means.
        env = {k: v for k, v in os.environ.items() if not k.startswith(("EXPO_", "PEEK_")) and k not in ("NODE_ENV", "CHEX_UPDATES_URL")}
        env.update(DEVICE="duo", POSES="open-up", APPEARANCES="dark", CHEX="local" if local else "kept",
                   MINIFY="false", VIDEO="", CLEAN="", COLD="", SIM_REPRO="",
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
        if git("rev-parse", "HEAD") != head or dirty() or (local and worker_key() != backend):
            raise SystemExit("Checkout changed during the run. Run again.")
        passed.write_text(head + "\n")
        print(f"passed in {time.monotonic() - start:.1f}s · {folder}")


def dirty():
    return git("status", "--porcelain", "--", "scripts", "uitests", "tests/worker.test.mjs", "src", "modules", "assets",
               "plugins", "patches", "*.json", "*.config.*")


def main():
    parser = argparse.ArgumentParser(prog="scripts/duo check", description=__doc__)
    scope = parser.add_mutually_exclusive_group()
    scope.add_argument("--base", help="compare HEAD with this revision")
    scope.add_argument("--all", action="store_true", help="run every focused suite")
    parser.add_argument("--plan", action="store_true", help="show selections without running a simulator")
    parser.add_argument("--fresh", action="store_true", help="ignore prior passes")
    args = parser.parse_args()
    args.home = os.environ.get("CHEX_APP_HOME", Path.home() / ".local/share/chex-app")
    os.chdir(Path(__file__).resolve().parents[1])
    head = git("rev-parse", "HEAD")
    if args.all:
        paths = []
        print(f"Duo {head[:8]} · all focused checks", flush=True)
    else:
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
    groups = select(paths, args.all)
    if not groups:
        print("No app changes need simulator checks.")
    for fixture, suites in groups.items():
        check(fixture, suites, args, head)


if __name__ == "__main__":
    main()
