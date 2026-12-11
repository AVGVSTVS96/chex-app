import assert from "node:assert/strict";
import test from "node:test";

import { arrived, newKey, quoteOf, said } from "../src/live/chat";
import { MediaId } from "../src/live/media";
import { TaskId } from "../src/live/tasks";
import type { Chat } from "../src/live/tasks";

const chat = (turns: Chat["turns"], waiting: Chat["waiting"] = [], total = turns.length): Chat => ({
  version: 1,
  sends: true,
  total,
  turns,
  waiting,
});

test("what you sent shows until chex has it waiting under its key, or said after you sent it", () => {
  const sent = { id: TaskId.parse("t"), key: "app-abc12345", text: "ship it", media: [], total: 2 };

  const before = [
    { from: "me" as const, text: "ship it" },
    { from: "chex" as const, text: "Shipped." },
  ];

  assert.equal(arrived(chat(before), sent), false);
  assert.equal(
    arrived(chat(before, [{ key: "telegram:app-abc12345", text: "ship it", at: "" }]), sent),
    true,
  );
  assert.equal(arrived(chat([...before, { from: "me", text: "ship it" }]), sent), true);
});

test("a chat cut to its latest turns still finds what you said after you sent it", () => {
  const sent = {
    id: TaskId.parse("t"),
    key: "app-abc12345",
    text: "and the docs",
    media: [],
    total: 150,
  };

  const latest = Array.from({ length: 100 }, (_, i) => ({ from: "chex" as const, text: `${i}` }));
  assert.equal(arrived(chat(latest, [], 150), sent), false);
  assert.equal(
    arrived(chat([...latest.slice(1), { from: "me", text: "and the docs" }], [], 151), sent),
    true,
  );
});

test("a photo sent with no words arrives as your turn holding that many photos", () => {
  const photo = { uri: "file:///shot.jpg", kind: "photo" as const, type: "image/jpeg" };
  const sent = { id: TaskId.parse("t"), key: "app-abc12345", text: "", media: [photo], total: 1 };
  const shared = { id: MediaId.parse("m1"), kind: "photo" as const };
  assert.equal(
    arrived(
      chat([
        { from: "me", text: "" },
        { from: "me", text: "" },
      ]),
      sent,
    ),
    false,
  );
  assert.equal(
    arrived(
      chat([
        { from: "chex", text: "Hi" },
        { from: "me", text: "", media: [shared] },
      ]),
      sent,
    ),
    true,
  );
});

const asked = (state: "open" | "answered" | "dismissed") => ({
  id: "7",
  from: "chex" as const,
  text: "Warm or cool?",
  ask: { id: "7", question: "Warm or cool?", options: ["Warm", "Cool"], multiple: false, state },
});

test("an answer or a dismissal shows until its ask is no longer open", () => {
  const base = { id: TaskId.parse("t"), key: "app-abc12345", media: [], total: 1 };
  const answer = { ...base, text: "Warm", settles: { ask: "7", choices: ["Warm"] } };
  const dismissal = { ...base, text: "", settles: { ask: "7", choices: null } };
  const waiting = [{ key: "app:app-abc12345", text: "Warm", at: "" }];

  assert.equal(arrived(chat([asked("open")], waiting), answer), false);
  assert.equal(arrived(chat([asked("open"), { from: "me", text: "Warm" }]), answer), false);
  assert.equal(arrived(chat([asked("answered")]), answer), true);
  assert.equal(arrived(chat([asked("open"), { from: "me", text: "" }]), dismissal), false);
  assert.equal(arrived(chat([asked("dismissed")]), dismissal), true);
});

test("an answer to a chex that lists no asks yet arrives as your turn, as before", () => {
  const sent = {
    id: TaskId.parse("t"),
    key: "app-abc12345",
    text: "Warm",
    media: [],
    total: 1,
    settles: { ask: "ask_1", choices: ["Warm"] },
  };

  assert.equal(arrived(chat([{ from: "chex", text: "Warm or cool?" }]), sent), false);
  assert.equal(
    arrived(
      chat([
        { from: "chex", text: "Warm or cool?" },
        { from: "me", text: "Warm" },
      ]),
      sent,
    ),
    true,
  );
});

test("a turn is quoted on one line, an ask by its question, and only when chex gave it an id", () => {
  assert.deepEqual(quoteOf({ id: "in_1", from: "me", text: " two\n\n  lines " }), {
    id: "in_1",
    from: "me",
    text: "two lines",
  });
  assert.deepEqual(quoteOf({ ...asked("open"), text: "" }), {
    id: "7",
    from: "chex",
    text: "Warm or cool?",
  });
  assert.equal(quoteOf({ from: "chex", text: "Shipped." }), undefined);
});

test("app keys fit what chex takes", () => {
  assert.match(newKey(), /^app-[\w-]{8,60}$/u);
});

test("what you did in a thread reads as an event, and a voice message as your words", () => {
  assert.deepEqual(said({ from: "me", text: "(answered in the app) Ship it?: Yes" }), {
    kind: "event",
    label: "Answered in the app",
    text: "Ship it?: Yes",
  });
  assert.deepEqual(said({ from: "me", text: "(vote: Go)" }), {
    kind: "event",
    label: "Vote: Go",
    text: "",
  });
  assert.deepEqual(said({ from: "me", text: "(voice message) call mom" }), {
    kind: "me",
    text: "call mom",
  });
  assert.deepEqual(said({ from: "me", text: "ship it (later)" }), {
    kind: "me",
    text: "ship it (later)",
  });
  assert.deepEqual(said({ from: "chex", text: "(aside) done" }), {
    kind: "chex",
    text: "(aside) done",
  });
});
