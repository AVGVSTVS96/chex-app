# External constraints and platform traps

Platform behaviors, upstream patches, and operational constraints that code, types, lints, and unit tests cannot explain on their own.

## iPhone Duo, iOS, and SwiftUI

- **Xcode 27.1+ for iPhone Duo SDK (`modules/pose`):** Duo fold and side-column APIs require Xcode 27.1+. Simulator checks use `Xcode-beta` (iOS 27.1 for Duo) and `Xcode-27.3-beta` (iOS 27.3 for iPad); `scripts/ship-native` builds with Xcode 27.3 beta.
- **No RN `transform` on a SwiftUI `Host`:** SwiftUI does not see React Native transforms, so accessibility and XCUITest keep the pre-transform frame. Move views containing a `Host` via layout, inside SwiftUI, or natively (`modules/sidebar` shifts layers under a stationary container while hiding the scrim-covered app from accessibility).
- **Use `maxHeight`, never fixed height, inside keyboard-avoiding `Host`s:** When the keyboard shrinks `<Host avoids="keyboard">`, SwiftUI centers content taller than its frame halfway off the top. Page/container views use `upTo()` (`src/components/tasks/page-at.tsx`).
- **One-way sizing:** Avoid measuring a child to size its parent; circular measurement causes non-deterministic layout.
- **Overlays on `bleed()` views:** Views drawn over a `bleed()` SwiftUI surface extend past safe areas and must inset themselves (e.g., `src/components/media/camera.tsx` reads the sheet's safe area through `SafeAreaProvider` in `src/components/media/add-media.tsx`).
- **`patches/@expo+ui+58.0.27.patch`:** Drops `HostViewContentMarginsMitigation` in `HostView.swift` (without it, Expo UI adds an 84pt leading margin to SwiftUI scroll views and sheets in left-hand Split View on iPhone Duo), drops `resolvesChildPercentages` on `Column`/`Row` (avoids repeated child re-measurement that stalled rotation), and adds `BottomSheet.keepMounted`.
- **Simulated Split View is React Native only:** iOS Split View cannot be launched natively on the simulator. On Calls (`/` in `src/app/index.tsx`), `?split=first|second` and `&share=<0..1>` shrink only the React Native window; SwiftUI sheets, safe area, and size class remain the full screen's.

## Hermes runtime

- **Hermes vs. Node typechecking:** App code (`src/`, `modules/`) typechecks against React Native's bundled Hermes (`tsconfig.app.json` + `src/hermes.d.ts`), while scripts, tests, and tools typecheck against Node (`tsconfig.node.json`). If a JS method fails typecheck in app code, assume it is missing on the phone — write around it rather than widening `tsconfig.app.json` or adding unverified declarations to `src/hermes.d.ts`.

## Signing and shipping

- **Mac development certificate & `xtool`:** The paid Apple team signs with the Mac's development certificate, whose private key stays in the Mac's login keychain (never unlocks over SSH). `xtool` on the server (Bassim's fork) only generates provisioning profiles and ad-hoc signs; `scripts/resign` signs frameworks, the Live Activity extension, and the app on the Mac via a one-off launch agent. **Never let `xtool` generate its own certificate** — that can revoke the Mac's cert and break every Xcode-signed app (including hex keyboard). Simulator builds do not touch signing.
- **1-year profile renewal:** Paid team provisioning profiles expire a year after a native install; OTA JS updates do not renew them. Run `npm run ship:native -- --rebuild` to publish a fresh native build even when the runtime fingerprint is unchanged.
- **Update server, release checkout, and `hangar` handoff:** Release scripts run from `~/.local/share/chex-app/release` (`origin/main` + `.env.local`). OTA JS publishes to `updates/store.mts` (served by the `chex-app-updates` systemd user service); native builds publish to `/install/` and `hangar` without silent auto-install. Tapping the app's "Update ready" toast opens `hangar://update/<bundle id>` (return scheme `<bundle id>-<number>`) or falls back to the `itms-services://` manifest URL for iOS's system OTA install prompt.
