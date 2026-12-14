import assert from "node:assert/strict";
import test from "node:test";

import { Channel } from "../src/live/channels";
import type { ChannelLive } from "../src/live/channels";
import { said } from "../src/live/chat";
import { linesOf, pointersIn } from "../src/live/general";
import { WorkId } from "../src/live/tasks";
import type { Chat } from "../src/live/tasks";

const channel = (id: string, name: string, more: Partial<Channel> = {}) =>
  Channel.parse({
    id,
    name,
    kind: "channel",
    session: `hs_${id}`,
    status: null,
    archived: false,
    updatedAt: "2026-12-08T08:00:00.000Z",
    ...more,
  });

const live = (more: Partial<ChannelLive>): Partial<Channel> => ({
  live: {
    state: "idle",
    running: false,
    line: "",
    at: "2026-12-08T08:00:00.000Z",
    since: "2026-12-08T08:00:00.000Z",
    agents: { working: 0, total: 0 },
    ...more,
  },
});

const release = channel("ch_release", "Release 2.4", live({ state: "needs" }));
const backup = channel("ch_backup", "Nightly backup", live({ failed: true }));
const general = channel("ch_general", "General", { kind: "general" });
const channels = [general, release, backup];

test("a link to one thread names it and leaves its label in the words", () => {
  assert.deepEqual(
    pointersIn("[Release](chex://channel/ch_release) is built. Ship it?", channels),
    { text: "Release is built. Ship it?", linked: [release] },
  );
});

test("links to several threads name each once, in the order they're linked", () => {
  const { text, linked } = pointersIn(
    "[Backup](chex://channel/ch_backup) stopped, [2.4](chex://channel/ch_release) waits, and [the backup](chex://channel/ch_backup) again.",
    channels,
  );

  assert.equal(text, "Backup stopped, 2.4 waits, and the backup again.");
  assert.deepEqual(linked, [backup, release]);
});

test("a link to a thread this app doesn't know, or to General, reads as its label", () => {
  assert.deepEqual(
    pointersIn(
      "See [Gone](chex://channel/ch_gone) and [here](chex://channel/ch_general).",
      channels,
    ),
    { text: "See Gone and here.", linked: [] },
  );
});

test("other links stay as they are", () => {
  const text = "The [map](https://example.com/map) is ready.";
  assert.deepEqual(pointersIn(text, channels), { text, linked: [] });
});

type Turn = Chat["turns"][number];

const chat = (turns: Chat["turns"], total = turns.length): Chat => ({
  version: 1,
  sends: true,
  total,
  turns,
  waiting: [],
});

test("a stamp leads the first message and each one an hour or more after the last", () => {
  const lines = linesOf(
    chat([
      { from: "me", text: "morning", at: "2026-12-08T08:34:00.000Z" },
      { from: "chex", text: "Morning.", at: "2026-12-08T08:35:00.000Z" },
      { from: "me", text: "and now?", at: "2026-12-08T09:35:00.000Z" },
    ]),
    channels,
    [],
  );

  assert.deepEqual(
    lines.map((line) => line.kind),
    ["stamp", "said", "said", "stamp", "said"],
  );
});

test("what you forwarded says where from, and what you're sending follows what was said", () => {
  const sent = {
    id: general.id,
    session: general.session,
    key: "app-1",
    text: "ship it",
    media: [],
    total: 1,
  };

  const forwarded: Turn = {
    from: "me",
    text: "call the plumber",
    via: { kind: "call", id: "call_1", name: "Call Dec 7", forwarded: true },
  };

  const siri: Turn = { from: "me", text: "(asked Siri) what's next" };
  const lines = linesOf(chat([forwarded, siri], 12), channels, [sent]);

  assert.deepEqual(said(forwarded), {
    kind: "routed",
    text: forwarded.text,
    label: "Forwarded from Call Dec 7",
  });
  assert.deepEqual(said(siri), { kind: "event", text: "what's next", label: "Asked Siri" });

  assert.deepEqual(lines, [
    { kind: "said", key: "turn 10", turn: forwarded, text: forwarded.text, linked: [] },
    { kind: "said", key: "turn 11", turn: siri, text: siri.text, linked: [] },
    { kind: "sending", key: "app-1", sent },
  ]);
});

test("a question is a card with what's on its way to it, and its picked answer isn't said twice", () => {
  const asked: Turn = {
    id: "1",
    from: "chex",
    text: "Morning or afternoon?",
    ask: {
      id: "1",
      question: "Morning or afternoon?",
      options: ["Morning", "Afternoon"],
      multiple: false,
      state: "answered",
      choices: ["Morning"],
    },
  };

  const open: Turn = {
    id: "3",
    from: "chex",
    text: "Ship it?",
    ask: { id: "3", question: "Ship it?", options: ["Yes", "No"], multiple: false, state: "open" },
  };

  const answer = {
    id: general.id,
    session: general.session,
    key: "app-2",
    text: "Yes",
    media: [],
    total: 3,
    settles: { ask: "3", answer: { choices: ["Yes"] } },
  };

  const lines = linesOf(
    chat([
      asked,
      {
        id: "in_1",
        from: "me",
        text: "Morning",
        answerTo: "1",
        replyTo: { id: "1", from: "chex", text: "…" },
      },
      open,
    ]),
    channels,
    [answer],
  );

  assert.deepEqual(lines, [
    { kind: "ask", key: "ask 1", turn: asked, ask: asked.ask },
    {
      kind: "ask",
      key: "ask 3",
      turn: open,
      ask: open.ask,
      count: { index: 1, total: 1 },
      sent: answer,
    },
  ]);
  assert.equal(linesOf(chat([open]), channels, [answer])[0]?.key, lines[1]?.key);
});

test("a mirrored task and its link give one target, alongside ordinary channels", () => {
  const task = { id: WorkId.parse("tk_release"), kind: "ready" as const };
  assert.deepEqual(
    pointersIn(
      "[Ship](chex://task/tk_release) after [Backup](chex://channel/ch_backup)",
      channels,
      task,
    ),
    { text: "Ship after Backup", linked: [{ id: task.id, name: "Ship" }, backup] },
  );
  assert.deepEqual(pointersIn("Ready", channels, task).linked, [
    { id: task.id, name: "View task" },
  ]);
});
