import assert from "node:assert/strict";
import test from "node:test";

import { Channel } from "../src/live/channels";
import type { ChannelLive } from "../src/live/channels";
import { linesOf, pointersIn, signOf } from "../src/live/general";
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
    bindings: [],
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

test("a thread's sign is what it needs first, then that it stopped, then that it works", () => {
  assert.equal(signOf(release), "needs");
  assert.equal(signOf(backup), "failed");
  assert.equal(signOf(channel("ch_a", "A", live({ state: "needs", failed: true }))), "needs");
  assert.equal(signOf(channel("ch_b", "B", live({ state: "working", running: true }))), "working");
  assert.equal(signOf(channel("ch_c", "C", live({}))), undefined);
  assert.equal(signOf(channel("ch_d", "D")), undefined);
});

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
      { from: "hex", text: "Morning.", at: "2026-12-08T08:35:00.000Z" },
      { from: "me", text: "and now?", at: "2026-12-08T09:35:00.000Z" },
    ]),
    channels,
    [],
  );

  assert.deepEqual(
    lines.map((line) => line.kind),
    ["stamp", "mine", "hex", "stamp", "mine"],
  );
});

test("what you forwarded says where from, and what you're sending follows what was said", () => {
  const sent = { key: "app-1", text: "ship it", media: [], total: 1 };

  const lines = linesOf(
    chat(
      [
        {
          from: "me",
          text: "call the plumber",
          via: { kind: "call", id: "call_1", name: "Call Dec 7", forwarded: true },
        },
        { from: "me", text: "(asked Siri) what's next" },
      ],
      12,
    ),
    channels,
    [sent],
  );

  assert.deepEqual(lines, [
    {
      kind: "mine",
      key: "turn 10",
      text: "call the plumber",
      under: "Forwarded from Call Dec 7",
      forwarded: true,
    },
    { kind: "mine", key: "turn 11", text: "what's next", under: "Asked Siri" },
    { kind: "mine", key: "app-1", text: "ship it", sent },
  ]);
});
