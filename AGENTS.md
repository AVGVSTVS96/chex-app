# Development

Read https://docs.expo.dev/versions/v58.0.0/ before changing Expo code.

Build with Xcode 27.1 or newer: the iPhone Duo's fold and side column come from its SDK (`modules/pose`). `ship:native` builds with Xcode 27.3, whose SDK is the first where Siri can use Ask hex (`plugins/siri`); older ones build it as a plain intent Siri ignores.

## How it works

The app is a phone for hex. It sends its WebRTC offer to hex's voice plugin (`EXPO_PUBLIC_HEX_URL`, reached over Tailscale), which starts the GPT-Live 1 session with hex's instructions and hands every request to hex's Claude Code session. The app holds the audio, the data channel for mute and End, and the captions; it has no server or API key of its own.

A build that also has `EXPO_PUBLIC_HEX_FRESH_URL` and `EXPO_PUBLIC_HEX_FRESH_TOKEN` shows a Server row in settings, hex or chex (id `fresh`, the Worker `chex-fresh`), whose calls run a clean Claude Code with its own prompts. The app opens chex until hex is picked there. `src/hex/server.ts` is the one place that says where each is and what it has; the choice is kept on the device and the app restarts into it, with each server's kept answers apart, so going back to hex shows what it showed before. hex opens the old app: the call screen, with hex's own Tasks (`src/archive/hex`) over it. chex opens three native tabs (`src/app/_layout.tsx`): Chat, General (`kind === "general"` in `/channels`): its messages (`/channels/:id/chat`) in bubbles, where a `chex://channel/ch_…` link to a thread names it above the message, or in chips when it links several, and opens it here (`linesOf`, `src/live/general.ts`): beside General where the open Duo stands upright, in its place elsewhere; Tasks; and Calls (`src/calls`), v4's call stage: History and Settings in its top corners, the orb, and Call hex or a call's controls, with a call's words under the orb, or on a page of their own wherever a fold gives them one (`arrange`). History is a sheet from the leading edge over the whole window, a picked call's transcript takes the call's place with the call kept in a bar, and settings is a page over it that Back closes. Tasks (`SessionTasks`) lists every channel but General (`/channels?include=archived`, `TaskList`), each with the sign `signOf` reads from its `live`, those that want him first; open upright a task's thread opens beside the list, which alone takes the screen. A task opens as its channel's thread (`Thread`, `src/components/thread`, read by `useThread`): its messages (`/channels/:id/chat`), each of his stamped after a gap in time and saying where it was forwarded from (`via`), each of hex's with the files it sent as cards (`files`, `/uploads/:id`); hex's open question (`GET /channels/:id`'s `ask`) with its options as buttons that answer it (`/channels/:id/answer`); a glass line of what hex and its workers are doing while it works (`workOf`); and a glass field that writes into the channel, or stops its turn (`/channels/:id/stop`). Its header (`ThreadHeader`) is a capsule with the channel's sign, which opens the task's drawer, and Mark done, which closes the channel or reopens it. Chat's field is the thread's (`Composer`), with Call hex where a thread has Stop. The drawer (`TaskDrawer`, over every tab, opened by `openDrawer(channel)` or a `?drawer=<channel>` link) reads `/channels/:id`: the lead, progress and steps, workers, decisions, resources and activity.

## Voice implementation

- Keep microphone audio active during replies and while iOS is backgrounded or locked.
- Preserve mute acknowledgments, explicit End, and unmount cleanup.
- Lock voice selection while connecting, connected, or ending. The voice is fixed at session creation.

## Shipping to the iPhone and iPad

```
push main ── scripts/ship <commit> ─┬─ npm run ship:js -- <commit>   JS only: over the air, on both devices in seconds
                                     └─ npm run ship:native           native changed: one warm Mac build, onto the install link
```

- Every push to main ships by itself: hex's pipeline (`projects/pipeline` in hex) hears GitHub's push and runs `scripts/ship <commit>`, which runs `ship:js` and, when main's native code has no build yet, `ship:native` first. Run them yourself only to ship again; they queue. `ship:js` names the commit pushed and refuses unless main holds it, so a merge or push that failed never ships the rest of main. It publishes main's JS to the update server (`updates/store.mts`, the `hex-voice-updates` service on the server), and the app downloads it when it comes to the front and restarts into it right then, or, when a call is live, the next time it comes to the front with none.
- `ship:js` refuses when main's native fingerprint (the runtime version) has no build yet: native packages, `app.json`, `app.config.ts`, `plugins/`, `modules/` or `patches/` changed. Then run `npm run ship:native`: the Mac builds main unsigned in its one shared build folder (`~/Developer/hex-voice-release`), so Xcode only rebuilds what changed, signs it (below) and puts it on the install link, the update server's `/install/`. Nothing installs by itself: wherever Bassim is in the app, on a call too, an "Update ready" toast offers the new build, and his tap on it (which ends a call first) says Installing and hands off to hangar (`hangar://update/<bundle id>`), which installs it and reopens hex in it; without hangar the tap opens the install link as the link's page in Safari does (`useAppUpdates`, `UpdateToast`). `ship:native` gives the build the link's number as `CFBundleVersion`, registers the scheme `<bundle id>-<number>` hangar opens to bring it back, and puts it into hangar (`hangar put`) once hangar is on the server. A run builds only when main's runtime isn't on the link yet, and a run that waited behind another ships the newest main.
- Until he taps, his phone keeps the old runtime, and JS shipped after the new native build waits for it too.
- The app is signed by Bassim's paid Apple team with the Mac's development certificate (its key is in the Mac's login keychain), so xtool never makes its own: that could revoke the Mac's and break every app Xcode signed, hex keyboard too. `ship:native` has xtool on the server (Bassim's fork, whose `xtool sign` provisions an app for a certificate it holds without the key and signs ad hoc) make the profiles, then `scripts/resign` signs on the Mac with the keychain identity that has the certificate's serial, the frameworks, the Live Activity extension and the app, each with its profile's entitlements. The keychain opens only in the login session, so that runs as a one-off launch agent. Simulator builds on the Mac don't touch signing.
- Both ship what's on origin/main, from the release checkout `~/.local/share/hex-voice/release` and its `.env.local` (see `.env.example`), and both wait their turn, so any agent can run them at any time.
- `scripts/rollback` puts what went out before the latest back, in one step: the JS update before the latest when one went out since the latest native build, else the native build before it (the install link and hangar, whose automatic installs put it on). `scripts/rollback js` or `native` picks, and running it again goes forward. It changes what's live, not main: revert the commit too, or the next push ships it again.
- The paid team's profile stops the app opening a year after a native install. Over-the-air updates don't renew it; `ship:native --rebuild` puts main on the link even when its runtime is there already, and his install of it does.

## Checking on the Duo

Checks run in lanes, each a Duo simulator on iOS 27.1 and an iPad on 27.3 with its own Mac folder, stand-in port and lock, one of the pair booted at a time and kept booted between checks: a check takes whichever of lanes 1 ("hexvoice Duo") and 2 ("2 hexvoice Duo") is free, and `scripts/duo verify` has its own ("verify hexvoice Duo"), so it never waits behind them. Checks wait for a lane, and for the Mac's simulator turn, in the order they came; `FIRST=1 scripts/duo …` puts the check he's waiting on ahead of the rest. All lanes install the simulator builds lane 1 makes. Stopping a check here (TERM or Ctrl-C) stops all of it on the Mac at once, its UI tests and recorder included, and on the Mac a check holds its lane's own lock while it runs. After a swipe or a change of Split View, a tap script's `settle` waits until the screen holds still. Never copy the app to the Mac.

```
scripts/duo peek [dir] [url...]   fast warm shot from a working tree (defaults: open-up, dark; no commit/XCUITest; live Metro once dev-build exists)
scripts/duo dev-build [dir]       builds the cached Debug dev-client simulator app for live Metro (or pass METRO=1 to peek)
scripts/duo shoot [ref] [states]  states file (default scripts/duo-states) × POSES × APPEARANCES (warm via /__peek; COLD=1 for cold XCUITest)
scripts/duo tap [ref] [taps]      a tap script (default scripts/duo-taps) played by XCUITest: real taps, folds
scripts/duo batch [ref] <spec...> prepare/sync once, then run shoot[:file] and tap[:file] back to back
scripts/duo verify [ref]          check, scripts/duo-moves filmed, judged by a fresh reviewer
scripts/duo fold [ref] [states]   films Tasks through FOLDS, counts each move's wrong frames
scripts/duo phone [update]        a screenshot of his real Duo while hex voice alone fills it; OPEN=<url> after a minute untouched
```

- While iterating (including parallel feature branches), use `scripts/duo peek` on only the screen(s) you edited — or scope `shoot`/`tap` with `POSES=`, `APPEARANCES=dark`, `FAST_FAIL=1`, and a minimal states file. Reserve the full 4-pose dark+light matrix (run via `scripts/duo batch <ref> shoot tap ...`) for once before merging/shipping, and take a `scripts/duo phone` screenshot after. A report says which of these didn't happen ("not seen on your Duo: …") and labels faked states, like the demo call.
- `HEX` defaults to `kept` (replay cached/fixture answers; pass `ANSWERS=<file>` to overlay, `HEX=live` to proxy live hex). `CLEAN=1` forces a full uninstall; `NO_SHEET=1` skips contact sheets; `DUO_KEEP_TREES=1` saves accessibility trees on passing runs.
- A change to layout, the toolbar or poses also passes `POSES=open-up scripts/duo tap <ref> scripts/duo-fold-taps`, which folds and turns the Duo with Tasks open and checks the tab bar stays off the Tasks page.
- A change to what opens and closes (Calls, Tasks, settings) also passes `scripts/duo tap <ref> scripts/duo-calls-taps`.
- A change meant to make folding, opening or turning smoother proves it with `scripts/duo fold` before and after: it counts the frames the app shows a wrong layout once iOS's own part of each move has landed, timed by a plain UIKit app filmed alongside (`FOLD_PROBE`, its simulator build on the Mac), into `fold/table.md` with a sheet per move.
- `scripts/duo phone` takes a picture only while hex voice alone fills his screen and keeps it only if it stayed there, untouched; `OPEN` changes what he sees, so it waits until he's left the app alone (`IDLE`, 60 s).
- Checks never reach hex: the app under check talks to `scripts/duo-hex.mjs` on the Mac, which reads his real tasks and drops every write, so no shot or tap can answer, act or call for him.
- iOS's Split View can't be started on the simulator: add `&split=first` or `&split=second` to a state's URL to lay the app out beside a stand-in app, with its own safe area and the pose in its coordinates; `&share=0.75` gives it that share of the screen (half by default), and `&size=regular` keeps a regular width, which it otherwise drops. Only React Native sees the smaller window: sheets still present from the whole screen, and SwiftUI's safe area and size class stay the screen's.
- A state is a line in `scripts/duo-states` (or the file you pass): its name and a URL that opens the app straight into it, shot once the app has drawn and loaded it. Shots show the simulator's real status bar.
- The JS is bundled on the server and dropped into a simulator build of the commit's native fingerprint, so a JS change never rebuilds native code. Shots land in `~/.local/share/hex-voice/shots/<commit>/`, with one sheet per pose.

## Code

Keep the architecture and code clean, and bring each part you touch a step closer to pstack's principles (https://github.com/cursor/plugins/tree/main/pstack): clean organization and compartmentalization, clean call stacks, no indirection, and little if any workarounds or band-aids.

Layout breaks here when JS and SwiftUI both place the same view, so where iOS already places something, let it:

- On iPhone Duo the native tab bar takes the side column, so each tab lays out beside it (`TabPage`), and the call screen there lays out as it does in Split View. The column holds one thing of the app's, Back, 10 above the pill iOS draws for the tab bar (`Shell`, placed by `pillOf`): a page hands it its Back with `useColumnBack` and draws its own only where there's no column. The dock's foot comes from there too (`useDockFoot`).
- Every Host is `@/ui/host`'s (lint holds it). It keeps clear of nothing unless it holds a field (`avoids="keyboard"`, Tasks' pages) or presents a sheet (`avoids="system"`), so the keyboard never moves a view it covers.
- Every React Native ScrollView is `@/ui/scroll`'s (lint holds it), so a drag down any scrolling content lets the keyboard go, as Tasks' SwiftUI scroll views do (`scrollDismissesKeyboard`).
- A SwiftUI view that fills past the safe area does it with `@/ui/bleed`'s `bleed()` (lint holds it), and what's drawn on it, like a border, goes inside the call: SwiftUI lays out what comes after `ignoreSafeArea` in the safe area, so the camera sheet's bevel once stopped short of the Duo's side column. What sits on such a view keeps clear itself: the camera's controls read the sheet's own safe area through the `SafeAreaProvider` around it.
- A Host's SwiftUI content gets its horizontal room from the Host's frame alone. Our `@expo/ui` patch drops Expo UI's iPhone Duo content margin, which in a Split View window on the left gave every scroll view under a Host, and every sheet it presents, the screen's 84pt leading inset that nothing else there keeps to: Tasks' rows sat 84pt inside its title and filters.
- A SwiftUI view's height is the most it may take (`maxHeight`, `upTo()` in `tasks-view.tsx`), never a fixed size. The keyboard shortens the Host it covers, and a view taller than its Host is centered, half off the top with its foot under the keyboard.
- Never move a view that holds a Host with a React Native transform. SwiftUI never hears about it, so accessibility and tap tests keep the old spot. Move it by layout, or inside SwiftUI.
- Where something sits decides only where it goes, never how it looks. A component's corners, surfaces and spacing come from `src/ui/tokens.ts` (`radius`, `metrics`, `space`) and `circle` in `theme.ts`, so it has one look on every screen and pose; `tests/look.test.ts` fails on a raw corner.
- Layout reads the window's `Room` (`src/screens/window.ts`), never the device's pose: iOS reports the fold and the bar's side for the device, and in Split View they lie outside the window. `tests/window.test.ts` keeps the pose to that one module and lays out every window size with the fold anywhere.
- A view takes its size from the container it's in, never from the window: only the call screen divides the window (`useViewport` is held to `src/call` and `src/screens` by lint) and hands each part its own rect. Tasks' pages, in a Duo page, a pane or a sheet, are laid out by `PagesView` (`modules/pages`) from the width SwiftUI gives them, one at a time, side by side or in columns, and it tells JS which shape it chose; a width JS passes is only the first guess.
- Folding moves nothing: the room's fold is only the line where it divides the window, with no angle, state or thickness, so partly open lays out exactly as open flat.
- A size flows one way: the container gives it and the content fills it, or the content states it and the container fits it. Never measure a view to size the thing that sizes it; the settings sheet opened at a different width each time that way.
- Prove layout on the real renderer: `scripts/duo tap` can `type` into a field, check it's `above-keyboard` or that there's `no-keyboard`, and `mark` a view then check it holds `still`, same place and size.

## Checks

Run `npm run check`.

Code that runs on the phone (`src/`, `modules/`) is typechecked against what React Native's Hermes has (`tsconfig.app.json`, plus `src/hermes.d.ts` for the newer Array methods it has), and everything else against Node (`tsconfig.node.json`). A method missing there is missing on the phone: write it another way, and add it only once the Hermes that React Native ships has it.
