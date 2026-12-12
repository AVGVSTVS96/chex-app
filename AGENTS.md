**chex-app** is the iOS app (iPhone Duo and iPad) for chex: Chat, Tasks, and GPT-Live 1 voice calls through the `chex-fresh` Cloudflare Worker, with no server or API key of its own.

Read https://docs.expo.dev/versions/v58.0.0/ before changing Expo code.

**layout:** Let iOS or SwiftUI place and size the views it manages. See [Duo layout](docs/constraints.md) when changing SwiftUI hosts or updating `@expo/ui`.

**checking on the Duo:** Use `scripts/duo` for simulator verification and real-device screenshots (run `scripts/duo help` for commands, flags, and area-specific tap suites) — never copy the repo to the Mac manually, as `scripts/duo` manages builds and simulator lanes. While iterating, use `scripts/duo peek` on only the screen you edited (or scope `shoot`/`tap` with `POSES=`, `APPEARANCES=dark`, `FAST_FAIL=1`). Reserve the full 4-pose dark+light matrix (`scripts/duo batch <ref> shoot tap ...`) for before merging or shipping, and take a `scripts/duo phone` screenshot after shipping. Be explicit about what wasn't verified on the real Duo and label any faked states (such as the demo call).

**shipping:** Pushing to `main` runs checks and ships through `~/Developer/pipeline`. See `scripts/ship-status` for the published build and device reports. Use the Mac’s existing development certificate, shared with hex keyboard. Never let `xtool` create a new one.

**check:** `npm run check` runs typecheck, lint, tests, script tests, and format check. `npm run format` formats.
