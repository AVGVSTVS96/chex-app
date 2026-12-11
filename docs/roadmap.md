# chex roadmap

Parked items — not the current focus yet. For the active spec and build order, see `chex/docs/design.md`.

## Siri for chex

Build and wire a Siri `AppIntent` / `ToolIntent` directly against chex's Worker and App API (`/channels`), replacing the old `Ask hex` intent in `plugins/siri/` that still talks to old hex. Keep long-running progress reporting and stop support.

## Live Activities

Extend Live Activities beyond active calls (`src/live/call-activity.tsx`) to surface chex work on the Lock Screen and Dynamic Island — active sessions, progress, and items waiting on input — backed by chex's channel/work state.

## Project topics in the app

Give project topics in the app their own scoped context (like Slack channels and channels in Claude Duet) and let each topic spawn its own task sessions (like Claude Duet), while General retains full cross-project context (like Duet's Everything).

## Multi-harness and multi-model support

Expand chex beyond Claude Code, starting with Gemini 4 Neon via Antigravity (`antigravity acp`, Step 2 in `chex/docs/design.md` for General and then calls), and follow with additional harnesses/models and model selection across sessions and workers.
