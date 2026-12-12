**chex-app** is the iOS app (iPhone Duo and iPad) for chex: Chat, Tasks, and GPT-Live 1 voice calls through the `chex-fresh` Cloudflare Worker, with no server or API key of its own.

**platform & docs:** Read https://docs.expo.dev/versions/v58.0.0/ before changing Expo code. Before touching Duo layout, SwiftUI Hosts, native modules, Hermes typing, or signing/shipping, read [docs/constraints.md](docs/constraints.md).

**layout:** Where iOS or SwiftUI already lays out a view, let it — layout breaks when JS and SwiftUI both try to place or size the same view.

**checking on the Duo:** Use `scripts/duo` for simulator verification and real-device screenshots (run `scripts/duo help` for commands, flags, and area-specific tap suites) — never copy the repo to the Mac manually, as `scripts/duo` manages builds and simulator lanes. While iterating, use `scripts/duo peek` on only the screen you edited (or scope `shoot`/`tap` with `POSES=`, `APPEARANCES=dark`, `FAST_FAIL=1`). Reserve the full 4-pose dark+light matrix (`scripts/duo batch <ref> shoot tap ...`) for before merging or shipping, and take a `scripts/duo phone` screenshot after shipping. Be explicit about what wasn't verified on the real Duo and label any faked states (such as the demo call).

**shipping:** Pushing to `main` auto-ships via `~/Developer/pipeline` (`scripts/ship`); run ship scripts manually only to re-ship, and use `scripts/rollback [js|native]` to revert what's live without reverting `main`. Never let `xtool` generate its own certificate: that can revoke the Mac's development cert and break Xcode-signed apps (including hex keyboard).

**check:** `npm run check` runs typecheck, lint, tests, script tests, and format check. `npm run format` formats.
