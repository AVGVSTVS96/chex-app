import assert from "node:assert/strict";
import test from "node:test";

import {
  buttonsOf,
  callIdOf,
  callOf,
  errorOf,
  footerOf,
  personaOf,
  showsWords,
  statusOf,
  voiceLocked,
  wakeOf,
  withSent,
  wordsOf,
} from "../src/call/call";
import type { Call } from "../src/call/call";
import { CallId } from "../src/live/calls";
import type { CallRecord } from "../src/live/calls";
import { MediaId } from "../src/live/media";
import type { LiveSnapshot, TranscriptEntry } from "../src/live/types";

const words: TranscriptEntry[] = [{ id: "user-0", role: "user", text: "Hi chex", startMs: 0 }];

const session = (change: Partial<LiveSnapshot> = {}): LiveSnapshot => ({
  status: "idle",
  error: null,
  muted: false,
  elapsedSeconds: 0,
  transcript: [],
  callId: null,
  ending: null,
  interrupted: false,
  ...change,
});

const sess = CallId.parse("sess_1");

const record = (change: Partial<CallRecord> = {}): CallRecord => ({
  id: CallId.parse("phone_1"),
  from: "phone-out",
  started: "2026-11-03T08:00:00.000Z",
  turns: [{ who: "voice", at: 0, text: "Hey, it is chex" }],
  tasks: [],
  ...change,
});

const nobody = { leaving: false };

const live = (change: Partial<LiveSnapshot> = {}) =>
  callOf(session({ status: "connected", callId: sess, transcript: words, ...change }), nobody);

const seen = (call: Call, viewing = false) => ({
  persona: personaOf(call, false),
  wake: wakeOf(call),
  status: statusOf(call),
  buttons: buttonsOf(call),
  words: showsWords(call, { viewing, cards: 0 }),
  footer: footerOf(call, viewing),
  error: errorOf(call),
  voiceLocked: voiceLocked(call),
});

test("before any call the orb rests asleep and alone, ready to start", () => {
  assert.deepEqual(seen(callOf(session(), nobody)), {
    persona: "idle",
    wake: 0,
    status: "Ready to start a conversation",
    buttons: { call: "start", mute: undefined, add: false },
    words: false,
    footer: undefined,
    error: undefined,
    voiceLocked: false,
  });
});

test("connecting here locks the voice, thinks, and offers to cancel", () => {
  assert.deepEqual(seen(callOf(session({ status: "connecting" }), nobody)), {
    persona: "thinking",
    wake: 0.5,
    status: "Connecting",
    buttons: { call: "cancel", mute: { muted: "none", enabled: false }, add: false },
    words: true,
    footer: undefined,
    error: undefined,
    voiceLocked: true,
  });
});

test("a live call here listens, speaks while chex talks, and goes quiet when muted", () => {
  assert.equal(personaOf(live(), false), "listening");
  assert.equal(personaOf(live(), true), "speaking");
  assert.equal(personaOf(live({ muted: true }), false), "idle");
  assert.equal(personaOf(live({ muted: true }), true), "speaking");
  assert.equal(statusOf(live()), "Conversation active");
  assert.equal(statusOf(live({ muted: true })), "Microphone muted");
  assert.deepEqual(buttonsOf(live()), {
    call: "end",
    mute: { muted: "none", enabled: true },
    add: true,
  });
  assert.deepEqual(buttonsOf(live({ muted: true })).mute, { muted: "app", enabled: true });
  assert.equal(wakeOf(live()), 1);
  assert.deepEqual(wordsOf(live()), words);
  assert.equal(footerOf(live(), false), undefined);
});

test("iOS taking the audio shows the microphone off and says the call is paused", () => {
  const paused = live({ interrupted: true });
  assert.deepEqual(buttonsOf(paused).mute, { muted: "app", enabled: true });
  assert.equal(personaOf(paused, false), "listening");
  assert.equal(statusOf(paused), "Conversation active");
  assert.deepEqual(footerOf(paused, false), {
    kind: "paused",
    text: "Paused while another app has the audio",
  });
});

test("telling chex to mute itself shows it muted, apart from the microphone, until you unmute it", () => {
  const said = (...kinds: ("muted" | "unmuted")[]) =>
    callOf(session({ status: "connected", callId: sess, transcript: words }), nobody, {
      moments: kinds.map((kind, at) => ({ at, kind, text: "" })),
    });

  const hushed = said("muted");

  assert.equal(personaOf(hushed, false), "idle");
  assert.equal(statusOf(hushed), "chex muted");
  assert.deepEqual(footerOf(hushed, false), { kind: "hushed", text: "chex muted · say “unmute”" });
  assert.deepEqual(buttonsOf(hushed).mute, { muted: "chex", enabled: true });
  assert.equal(footerOf(said("muted", "unmuted"), false), undefined);
  assert.equal(personaOf(said("muted", "unmuted"), false), "listening");

  const away = callOf(session(), {
    record: record({ moments: [{ at: 0, kind: "muted", text: "You muted chex" }] }),
    leaving: false,
  });

  assert.equal(footerOf(away, false)?.kind, "hushed");
  assert.deepEqual(buttonsOf(away).mute, { muted: "chex", enabled: false });

  const both = callOf(
    session({ status: "connected", callId: sess, muted: true, transcript: words }),
    nobody,
    { moments: [{ at: 0, kind: "muted", text: "" }] },
  );

  assert.equal(statusOf(both), "Microphone and chex muted");
  assert.deepEqual(footerOf(both, false), { kind: "hushed", text: "chex muted" });
  assert.deepEqual(buttonsOf(both).mute, { muted: "app", enabled: true });
  assert.equal(personaOf(away, false), "idle");
});

test("ending a call here thinks, keeps the microphone as it was, and lets nothing be tapped", () => {
  const ending = callOf(
    session({ status: "disconnecting", muted: true, transcript: words }),
    nobody,
  );

  assert.deepEqual(seen(ending), {
    persona: "thinking",
    wake: 0.5,
    status: "Ending conversation",
    buttons: { call: "ending", mute: { muted: "app", enabled: false }, add: false },
    words: true,
    footer: undefined,
    error: undefined,
    voiceLocked: true,
  });
});

test("a call that ended here says how and how long, and its words stay", () => {
  const ended = callOf(
    session({ callId: sess, ending: "you", elapsedSeconds: 125, transcript: words }),
    nobody,
  );

  assert.deepEqual(seen(ended), {
    persona: "idle",
    wake: 0,
    status: "Ready to start a conversation",
    buttons: { call: "start", mute: undefined, add: false },
    words: true,
    footer: { kind: "ended", id: "sess_1", text: "You hung up · 2 min", bad: false },
    error: undefined,
    voiceLocked: false,
  });
  assert.deepEqual(wordsOf(ended), words);
});

test("a call that never connected says so in red, with why, and offers to retry", () => {
  const failed = callOf(
    session({ status: "error", ending: "no-connect", error: "Cannot reach chex." }),
    nobody,
  );

  assert.deepEqual(footerOf(failed, false), {
    kind: "ended",
    id: undefined,
    text: "Couldn’t connect",
    bad: true,
  });
  assert.equal(errorOf(failed), "Cannot reach chex.");
  assert.equal(buttonsOf(failed).call, "retry");
  assert.equal(showsWords(failed, { viewing: false, cards: 0 }), false);
});

test("a dropped call shows its length in red", () => {
  const dropped = callOf(
    session({
      status: "error",
      callId: sess,
      ending: "dropped",
      error: "Connection lost.",
      elapsedSeconds: 45,
      transcript: words,
    }),
    nobody,
  );

  assert.deepEqual(footerOf(dropped, false), {
    kind: "ended",
    id: "sess_1",
    text: "Call dropped · 45 sec",
    bad: true,
  });
});

test("a past call on screen opens the words and hides how the last call ended", () => {
  const ended = callOf(session({ callId: sess, ending: "hex", elapsedSeconds: 30 }), nobody);
  assert.equal(footerOf(ended, true), undefined);
  assert.equal(showsWords(ended, { viewing: true, cards: 0 }), true);
});

test("a call chex holds elsewhere shows as the call, with its words and where it is", () => {
  const away = callOf(session(), { record: record(), leaving: false });
  assert.deepEqual(seen(away), {
    persona: "listening",
    wake: 1,
    status: "chex called you, on your phone",
    buttons: { call: "end", mute: { muted: "none", enabled: false }, add: true },
    words: true,
    footer: { kind: "elsewhere", text: "On your phone · chex called you" },
    error: undefined,
    voiceLocked: false,
  });
  assert.deepEqual(
    wordsOf(away).map(({ role, text }) => [role, text]),
    [["assistant", "Hey, it is chex"]],
  );
});

test("hanging up a call elsewhere shows it ending until chex confirms", () => {
  const leaving = callOf(session(), { record: record({ from: "web" }), leaving: true });
  assert.equal(personaOf(leaving, false), "thinking");
  assert.equal(statusOf(leaving), "Ending conversation");
  assert.equal(buttonsOf(leaving).call, "ending");
  assert.deepEqual(footerOf(leaving, false), {
    kind: "elsewhere",
    text: "On the web page · You called from the web page",
  });
});

test("a call elsewhere that ended stays on screen with how it ended and its words", () => {
  const ended = callOf(session(), {
    record: record({ ended: "2026-11-03T08:03:00.000Z", end: "hex" }),
    leaving: false,
  });

  assert.equal(ended.kind, "none");
  assert.deepEqual(footerOf(ended, false), {
    kind: "ended",
    id: "phone_1",
    text: "chex hung up · 3 min",
    bad: false,
  });
  assert.equal(showsWords(ended, { viewing: false, cards: 0 }), true);
  assert.equal(wakeOf(ended), 0);
});

test("with nothing said and no call, the words never open beside the orb", () => {
  const unanswered = callOf(session(), {
    record: record({ turns: [], ended: "2026-11-03T08:00:30.000Z", end: "no-answer" }),
    leaving: false,
  });

  assert.equal(showsWords(unanswered, { viewing: false, cards: 0 }), false);
  assert.equal(footerOf(unanswered, false)?.text, "No answer · 30 sec");
  const cancelled = callOf(session({ callId: sess }), nobody);
  assert.equal(showsWords(cancelled, { viewing: false, cards: 0 }), false);
});

test("an ask chex put on the call opens the words before anything is said", () => {
  assert.equal(showsWords(callOf(session(), nobody), { viewing: false, cards: 1 }), true);
});

test("the call going on now is named by chex once it answers, wherever it is", () => {
  assert.equal(callIdOf(callOf(session({ status: "connecting" }), nobody)), undefined);
  assert.equal(callIdOf(live()), "sess_1");
  assert.equal(callIdOf(callOf(session(), { record: record(), leaving: false })), "phone_1");
  assert.equal(callIdOf(callOf(session({ callId: sess, ending: "you" }), nobody)), undefined);
});

test("a call here wins over the one chex says it holds", () => {
  const both = callOf(session({ status: "connected", callId: sess }), {
    record: record(),
    leaving: false,
  });

  assert.equal(both.kind, "here");
  assert.equal(statusOf(both), "Conversation active");
});

test("an error from this phone’s last call goes once a call elsewhere is the last one", () => {
  const after = callOf(session({ status: "error", error: "Connection lost.", ending: "dropped" }), {
    record: record({ ended: "2026-11-03T08:01:00.000Z", end: "you" }),
    leaving: false,
  });

  assert.equal(errorOf(after), undefined);
  assert.equal(buttonsOf(after).call, "start");
});

const wordIds = (call: Call) => wordsOf(call).map(({ id }) => id);

test("what you sent a call shows among its words, going then sent, until the record of a call held elsewhere has it", () => {
  const photo = { uri: "file:///router.jpg", kind: "photo" as const, type: "image/jpeg" };

  const sent = (call: CallId, at: number, id?: string) => ({
    call,
    batch: `${at}`,
    picked: photo,
    id: id === undefined ? undefined : MediaId.parse(id),
    entry: { id: `sent ${at}`, role: "user" as const, text: "", startMs: at, media: photo },
  });

  const here = withSent(live(), [sent(sess, 500), sent(CallId.parse("other"), 100)]);
  assert.deepEqual(
    wordsOf(here).map(({ id }) => id),
    ["user-0", "sent 500"],
  );

  const phone = callOf(session(), {
    record: record({ moments: [{ at: 900, kind: "photo", text: "", media: MediaId.parse("m1") }] }),
    leaving: false,
  });

  assert.deepEqual(wordIds(withSent(phone, [sent(CallId.parse("phone_1"), 800)])), [
    "voice 0",
    "sent 800",
    "media m1",
  ]);
  assert.deepEqual(wordIds(withSent(phone, [sent(CallId.parse("phone_1"), 800, "m1")])), [
    "voice 0",
    "media m1",
  ]);
  assert.equal(withSent(callOf(session(), nobody), [sent(sess, 1)]).kind, "none");
});

test("on a call from this phone, a link chex sent shows in the words, under the answer", () => {
  const answered: TranscriptEntry[] = [
    ...words,
    { id: "assistant-1", role: "assistant", text: "Pushed it.", startMs: 4000 },
  ];

  const item = { _tag: "link" as const, title: "fix: retry", url: "https://github.com/o/r/pull/2" };

  const call = callOf(
    session({ status: "connected", callId: sess, transcript: answered }),
    nobody,
    { moments: [{ at: 3500, kind: "shown", text: item.title, item }] },
  );

  assert.deepEqual(
    wordsOf(call).map((entry) => entry.item ?? entry.text),
    ["Hi chex", "Pushed it.", item],
  );
});
