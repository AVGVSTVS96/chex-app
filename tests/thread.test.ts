import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import * as z from "zod/mini";

import { Chat, Task, TaskList } from "../src/live/tasks";
import {
  agentsIn,
  dayLabel,
  doingIn,
  listed,
  threadOf,
  workSpan,
  workWords,
} from "../src/live/thread";
import type { Entry } from "../src/live/thread";

const answers = z
  .record(z.string(), z.unknown())
  .parse(JSON.parse(readFileSync("scripts/duo-sessions.json", "utf-8")));

const task = (id: string) => Task.parse(answers[`/tasks/${id}`]);
const chat = (id: string) => Chat.parse(answers[`/tasks/${id}/chat`]);
const thread = (id: string) => threadOf(task(id), chat(id));

const shape = (entries: Entry[]) =>
  entries.map((entry) => {
    if (entry.kind === "said") {
      return `${entry.turn.from}: ${entry.turn.text.slice(0, 12)}`;
    }

    return entry.kind === "work" ? `work ${entry.steps.length}${entry.live ? " live" : ""}` : "day";
  });

test("a task's thread is its messages in order, with the work between them folded in", () => {
  assert.deepEqual(shape(thread("hs_trip")), [
    "me: Can you find",
    "work 4",
    "hex: Found three ",
    "day",
    "me: Pine Hollow,",
    "work 2",
    "hex: Booked Pine ",
  ]);
});

test("what a chat session said shows once, from its messages, and never as a step", () => {
  const steps = thread("hs_trip").flatMap((entry) => (entry.kind === "work" ? entry.steps : []));

  assert.equal(
    steps.some((step) => step.kind === "say"),
    false,
  );
});

test("its own notes with no step beside them aren't shown as work", () => {
  assert.equal(shape(thread("hs_trip")).at(-1), "hex: Booked Pine ");
});

test("a call's thread is what it said, since a call has no messages of its own", () => {
  assert.deepEqual(shape(thread("hs_call")), [
    "work 1",
    "hex: On it. Check",
    "work 1",
    "hex: Booked a tab",
  ]);
});

test("the work a session is doing now comes last and is live", () => {
  const last = thread("hs_garden").at(-1);

  assert.equal(last?.kind, "work");
  assert.ok(last?.kind === "work" && last.live);
  assert.equal(last.kind === "work" && doingIn(last), "Search the notes for bed sizes");
  assert.deepEqual(last.kind === "work" && agentsIn(last), ["a_beds", "a_seeds"]);
});

test("work that's over isn't live, and a session waiting on him has none running", () => {
  const works = thread("hs_lamp").filter((entry) => entry.kind === "work");

  assert.equal(works.length, 1);
  assert.equal(
    works.some((entry) => entry.live),
    false,
  );
});

test("a folded line says how long the work took and counts its steps and agents", () => {
  const work = thread("hs_trip").find((entry) => entry.kind === "work");

  assert.ok(work);
  assert.equal(workSpan(work), 230_000);
  assert.equal(workWords(work, "4 min"), "Worked · 4 min · 3 steps · 1 agent");
});

test("live work reads as working", () => {
  const work = thread("hs_garden").at(-1);

  assert.ok(work?.kind === "work");
  assert.equal(workWords(work, "2 min"), "Working · 2 min · 1 step · 2 agents");
});

test("a day is named Today, Yesterday or by its date", () => {
  const now = new Date(2026, 11, 8, 10, 0);

  assert.equal(dayLabel(new Date(2026, 11, 8, 1, 0).toISOString(), now), "Today");
  assert.equal(dayLabel(new Date(2026, 11, 7, 23, 0).toISOString(), now), "Yesterday");
  assert.equal(dayLabel(new Date(2026, 11, 2, 9, 0).toISOString(), now), "Dec 2");
});

test("Tasks leaves out a call that said nothing and ran no agent", () => {
  const { tasks } = TaskList.parse(answers["/tasks"]);

  assert.deepEqual(
    listed(tasks).map((row) => row.id),
    ["hs_lamp", "hs_garden", "hs_general", "hs_trip", "hs_call"],
  );
});
