<img src="assets/images/icon.png" alt="chex icon" width="128" height="128" />

# chex

An iPhone app for calling [chex](https://github.com/AVGVSTVS96/chex), your personal assistant, by voice. You talk with GPT-Live 1; chex's Claude Code session does the real work behind it and tells the voice what to say. Calls keep running with the screen locked, and your orb stays on the Lock Screen and in the Dynamic Island so one tap brings you back. You can talk over replies, pick any GPT-Live voice, and pull the orb down to read the conversation as it happens.

<table>
  <tr>
    <td width="33%"><img alt="A call: the orb, with the call controls beside it" src="docs/screenshots/call.png"></td>
    <td width="33%"><img alt="Tasks: what's waiting on you in each project, with a button to go through them with chex" src="docs/screenshots/tasks.png"></td>
    <td width="33%"><img alt="A project's page: the questions it needs you to answer" src="docs/screenshots/project.png"></td>
  </tr>
  <tr>
    <td align="center">On a call</td>
    <td align="center">Tasks</td>
    <td align="center">A project</td>
  </tr>
</table>

Built on David Mokos's [expo-gpt-live](https://github.com/davidmokos/expo-gpt-live) template (MIT): Expo SDK 58, native Expo UI controls, and six [AI Elements Persona](https://elements.ai-sdk.dev/components/persona) animations.

```
iPhone ── WebRTC offer ──► chex's Worker ──► gpt-live-1 session
   ▲                                              │ hands requests to
   └──────── audio, captions ◄────────────────────┘ a chex session (Claude Code)
```

The app has no server or OpenAI key of its own. [chex](https://github.com/AVGVSTVS96/chex)'s Worker starts each session with chex's instructions, so the app, chex's other clients and its phone number all reach the same chex.

## Get started

You need chex's Worker deployed with its `VOICE_TOKEN`, Node.js 22.13+, and macOS with Xcode 27.1+.

```sh
git clone https://github.com/AVGVSTVS96/chex-app.git
cd chex-app
npm ci
cp .env.example .env.local   # set EXPO_PUBLIC_CHEX_URL and EXPO_PUBLIC_CHEX_TOKEN to your Worker
```

Set `ios.bundleIdentifier` in `app.json` to your own, connect and unlock the phone, enable Developer Mode, and run:

```sh
npm run ios:device
```

Expo handles signing and installation. Expo Go cannot run this app because WebRTC and Rive need a native build.

## Development

```sh
npm run check
```

Run `npm run test:chex` to check handoffs and message delivery against a fresh local Chex Worker without a simulator. It uses the checkout in `~/Developer/chex` (override with `CHEX_ROOT`). Run `bun install` there first. The Worker uses temporary storage, scripted machine replies and fake Telegram.

`CHEX=local scripts/duo peek /chat` opens the same flower order scenario. `scripts/duo check` uses it for the retry journey. Other layout journeys use fixtures. Only the local Worker receives writes.

The call is in `src/call`: one `Call` model (`call.ts`), the session's owner at the app's root (`use-call.tsx`) and the call screen and its parts. Native controls and Persona renderers are in `src/components`, and the session and transport in `src/live`, along with the call's Live Activity (`call-activity.tsx`, built with `expo-widgets`). Its orb stills are rendered from the Persona files by `npm run activity-orbs`. See [dependency notes](docs/dependencies.md) for the Xcode workaround.

MIT. Persona assets keep their [upstream license and attribution](src/components/persona/assets/README.md).
