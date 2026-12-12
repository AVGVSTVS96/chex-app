**chex-app** is the iOS app (iPhone Duo and iPad) for chex: Chat, Tasks, and GPT-Live 1 voice calls through the `chex-fresh` Cloudflare Worker, with no server or API key of its own.

Read https://docs.expo.dev/versions/v58.0.0/ before changing Expo code.

**layout:** Let iOS or SwiftUI place and size the views it manages. See [Duo layout](docs/constraints.md) when changing SwiftUI hosts or updating `@expo/ui`.

**checking on the Duo:** Use `scripts/duo peek` for the screen you’re editing. After committing, `scripts/duo check` runs the relevant simulator journeys (`--plan` previews them). Before merging or shipping, run `scripts/duo batch HEAD shoot tap` across all four poses in dark and light. After shipping, take a real Duo screenshot with `scripts/duo phone`. Say what was simulated or unverified. Let `scripts/duo` manage the Mac checkout and simulators. See `scripts/duo help`.

**shipping:** Pushing to `main` runs checks and ships through `~/Developer/pipeline`. See `scripts/ship-status` for the published build and device reports. Use the Mac’s existing development certificate, shared with hex keyboard. Never let `xtool` create a new one.

**check:** `npm run check` runs typecheck, lint, tests, script tests, and format check. `npm run format` formats.
