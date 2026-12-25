import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import * as z from "zod/mini";

import { ChannelDetail, signOf } from "../src/live/channels";
import type { ChannelLive } from "../src/live/channels";
import {
  answerOf,
  asksOf,
  repliesAfter,
  operationsOf,
  fileNote,
  leadOf,
  modelName,
  plain,
  progressOf,
  spansOf,
  standingLine,
  stepLook,
  timelineOf,
  workersOf,
} from "../src/live/drawer";
import { clock } from "../src/live/tasks";
import { WorkDetail } from "../src/live/work";
import { drawerPlace } from "../src/screens/drawer-place";

const answers = z
  .record(z.string(), z.unknown())
  .parse(JSON.parse(readFileSync("scripts/duo-channels.json", "utf-8")));

const detailOf = (id: string) => ChannelDetail.parse(answers[`/channels/${id}`]);

const tasks = z
  .record(z.string(), z.unknown())
  .parse(JSON.parse(readFileSync("scripts/duo-sessions.json", "utf-8")));

const taskOf = (id: string) => WorkDetail.parse(tasks[`/v2/tasks/${id}`]);

const liveIn = (state: ChannelLive["state"], more: Partial<ChannelLive> = {}): ChannelLive => ({
  state,
  running: state === "working",
  line: "",
  at: "2026-12-08T08:20:00.000Z",
  since: "2026-12-08T08:02:00.000Z",
  agents: { working: 0, total: 0 },
  ...more,
});

const now = new Date("2026-12-08T08:51:00.000Z");
const shownAt = (at: string) => clock(new Date(at), now);

test("a step left in progress is drawn paused once its session is idle", () => {
  assert.equal(stepLook("in_progress", liveIn("working")), "running");
  assert.equal(stepLook("in_progress", liveIn("needs")), "running");
  assert.equal(stepLook("in_progress", liveIn("idle")), "paused");
  assert.equal(stepLook("in_progress", undefined), "paused");

  const crash = taskOf("tk_crash");
  assert.equal(crash.live?.state, "idle");
  assert.deepEqual(
    progressOf(crash).steps.map((step) => [step.status, step.look]),
    [
      ["in_progress", "paused"],
      ["pending", "next"],
    ],
  );
});

test("a failed session reads as stopped even while the server still calls it working", () => {
  const left = liveIn("working", { failed: true, agents: { working: 1, total: 1 } });
  assert.equal(stepLook("in_progress", left), "failed");
  assert.equal(stepLook("waiting", left), "paused");
  assert.equal(stepLook("completed", left), "done");
  assert.equal(stepLook("pending", left), "next");

  const sync = detailOf("ch_sync");
  assert.equal(sync.channel.live?.state, "working");
  assert.equal(signOf(sync.channel), "failed");
  assert.deepEqual(
    standingLine(sync.channel, now),
    [shownAt("2026-12-08T08:31:00.000Z")],
    "when it stopped, not how long it has worked or who is on it",
  );
  assert.deepEqual(
    progressOf({ ...taskOf("tk_garden"), live: sync.channel.live }).bar,
    ["done", "failed", "next"],
    "the step it was on when it stopped",
  );

  const workers = workersOf(sync, now);
  assert.deepEqual(
    workers.rows.map((row) => row.look),
    ["paused"],
    "the worker record the server left working",
  );
  assert.equal(workers.count, "1");
});

test("a waiting step asks only while the task needs him", () => {
  assert.equal(stepLook("waiting", liveIn("needs")), "asking");
  assert.equal(stepLook("waiting", liveIn("working")), "paused");
  assert.equal(stepLook("waiting", liveIn("idle")), "paused");
});

test("the status line says where the task stands, how long, and who is on it", () => {
  const garden = detailOf("ch_garden");
  assert.equal(signOf(garden.channel), "working");
  assert.deepEqual(standingLine(garden.channel, now), ["11 min", "2 workers"]);
  assert.deepEqual(progressOf(garden).steps, [], "only tasks have steps");

  const task = taskOf("tk_garden");
  assert.deepEqual(progressOf(task).bar, ["done", "running", "next"]);
  assert.equal(progressOf(task).count, "1 of 3");

  const lamp = detailOf("ch_lamp");
  assert.equal(signOf(lamp.channel), "needs");
  assert.deepEqual(standingLine(lamp.channel, now), [shownAt("2026-12-08T08:00:00.000Z")]);

  const done = { ...garden, channel: { ...garden.channel, archived: true } };
  assert.equal(signOf(done.channel), "done");
  assert.deepEqual(standingLine(done.channel, now), []);
  assert.deepEqual(
    progressOf({ ...task, task: { ...task.task, status: "completed" } }).bar,
    ["done", "done", "done"],
    "marked done, every segment is",
  );
});

test("a task leads with its description, else its last reply, and a channel's reply stays in its chat", () => {
  const { task, ...detail } = taskOf("tk_garden");
  assert.equal(leadOf({ ...detail, task: { ...task, description: "Plan it" } })?.text, "Plan it");
  assert.equal(leadOf({ ...detail, task })?.text, task.line);
  assert.equal(leadOf(detailOf("ch_garden")), undefined);
});

test("a worker shows its model and how long it has worked, or when it finished", () => {
  assert.equal(modelName("claude-opus-5-5"), "Opus 5.5");
  assert.equal(modelName("claude-sonnet-5"), "Sonnet 5");
  assert.equal(modelName("claude-haiku-4-5-20251001"), "Haiku 4.5");
  assert.equal(modelName("gpt-5.1-codex"), "gpt-5.1-codex");

  const garden = workersOf(detailOf("ch_garden"), now);
  assert.equal(garden.count, "2 working");
  assert.deepEqual(garden.rows[0], {
    id: "a_seeds",
    name: "Order seeds",
    look: "running",
    meta: "Sonnet 5 · 8 min",
    note: "Comparing two seed shops",
    steps: detailOf("ch_garden").workers[0]?.steps,
  });

  const [lamp] = workersOf(detailOf("ch_lamp"), now).rows;
  assert.equal(lamp?.look, "done");
  assert.equal(lamp?.meta, shownAt("2026-12-08T07:58:00.000Z"), "no model, so none is named");
  assert.match(lamp?.note ?? "", /dims and matches the hallway/u);

  assert.deepEqual(workersOf(detailOf("ch_backup"), now), { rows: [], count: "" });
});

test("a retry keeps the earlier worker's report and steps available", () => {
  const detail = detailOf("ch_trip");
  const [worker] = detail.workers;
  assert.ok(worker);
  const result = "The first listing was unavailable.\nTry this one instead.";

  const stopped = {
    ...worker,
    id: "first",
    state: "stopped" as const,
    result,
    since: "2026-12-05",
    end: "2026-12-05",
  };

  const { rows } = workersOf({ ...detail, workers: [stopped, worker] }, now);
  assert.deepEqual(
    rows.map((row) => row.id),
    [worker.id, stopped.id],
  );
  assert.equal(rows[1]?.note, result);
  assert.deepEqual(rows[1]?.steps, stopped.steps);
});

test("the timeline is what the agent said, with the work it did under it, newest first", () => {
  assert.equal(asksOf(detailOf("ch_lamp"))[0]?.question, "Warm or cool bulb for the porch?");

  const garden = taskOf("tk_garden");
  const [first] = garden.activity;
  assert.ok(first);

  const step = (id: string, kind: "think" | "say" | "run", minute: string) => ({
    ...first,
    id,
    kind,
    text: id,
    at: `2026-12-08T08:${minute}:00.000Z`,
    state: "done" as const,
  });

  const entry = { source: null, at: "2026-12-08T08:45:00.000Z" };

  const detail = {
    ...garden,
    activity: [
      step("build", "run", "44"),
      step("test", "run", "43"),
      step("Fixing it", "think", "42"),
      step("Here is what I found", "say", "41"),
      step("read", "run", "40"),
      step("Looking", "think", "39"),
      step("start", "run", "38"),
    ],
    updates: [
      { ...entry, id: "1", kind: "started", text: "Started" },
      { ...entry, id: "2", kind: "ask_answered", text: "Which shop? — The nearer one" },
      { ...entry, id: "3", kind: "ready", text: "The plan fits.", at: "2026-12-08T08:50:00.000Z" },
      { ...entry, id: "4", kind: "ready", text: "Ready", at: "2026-12-08T08:51:00.000Z" },
    ],
  };

  const { count, rows } = timelineOf(detail, now);
  assert.equal(count, "4 steps");
  assert.deepEqual(
    rows.map((row) => [row.text, row.rows.map(({ text }) => text), row.yours]),
    [
      ["The plan fits.", [], false],
      ["Which shop? — The nearer one", [], true],
      ["Fixing it", ["build", "test"], false],
      ["Looking", ["read"], false],
      ["", ["start"], false],
    ],
    "replies stay in the chat, and a status with nothing to say is left out",
  );
  assert.deepEqual(
    rows.map((row) => row.current),
    [false, false, true, false, false],
  );
});

test("a task that isn't running opens on its last reply", () => {
  const garden = taskOf("tk_garden");

  const turns = [
    { from: "chex" as const, text: "Started." },
    { from: "chex" as const, text: "It fits." },
    { from: "me" as const, text: "thanks" },
  ];

  const ready = {
    ...garden,
    task: { ...garden.task, runState: "idle" as const, status: "ready" as const },
  };

  assert.equal(answerOf(ready, turns)?.text, "It fits.");
  assert.equal(answerOf(garden, turns), undefined, "while it works, the last reply is an old one");
  assert.equal(
    answerOf(detailOf("ch_garden"), turns),
    undefined,
    "a project's reply is in its chat",
  );
});

test("a resource says what it is and how big", () => {
  const [packing] = detailOf("ch_trip").files;
  assert.ok(packing);
  assert.equal(fileNote(packing), "PDF, 47 KB");
  assert.equal(
    fileNote({ ...packing, name: "site.tar.gz", mimeType: "application/gzip", size: 5_400_000 }),
    "GZ, 5.1 MB",
  );
  assert.equal(
    fileNote({ ...packing, name: "notes", mimeType: "application/octet-stream", size: 12 }),
    "File, 12 bytes",
  );
});

test("each step says how it went", () => {
  const stepsOf = (id: string) =>
    timelineOf(detailOf(id), now).rows.flatMap((moment) => moment.rows);

  assert.equal(timelineOf(detailOf("ch_trip"), now).count, "5 steps · 1 failed");
  assert.deepEqual(
    stepsOf("ch_trip")
      .slice(0, 3)
      .map((row) => [row.tool, row.text, row.preview]),
    [
      ["Web", "Open pinehollow.example/book", ""],
      ["Edit", "Write notes/packing.md", ""],
      ["Run", "Check the calendar for the weekend", ""],
    ],
  );
  assert.equal(stepsOf("ch_garden")[0]?.preview, "running");
  assert.equal(stepsOf("ch_backup")[0]?.preview, "failed");
  assert.deepEqual(
    stepsOf("ch_sync").map((row) => row.preview),
    ["exit 65", ""],
    "nothing is running once the session has stopped",
  );
});

test("opening activity preserves the full command, multiline output and failure reason", () => {
  const trip = detailOf("ch_trip");
  const command = "Check all dates\nincluding Saturday and Sunday";
  const steps = trip.steps.map((step) => ({ ...step, detail: command }));
  const rows = timelineOf({ ...trip, steps }, now).rows.flatMap((moment) => moment.rows);
  assert.equal(rows[0]?.result, "Confirmation PH-2291");
  assert.equal(rows[0]?.detail, command);
  assert.equal(rows.find((row) => row.id === "t3")?.result, "Sat free\nSun free after 2");
  assert.equal(rows.find((row) => row.failed)?.result, "403 Forbidden");
});

test("the lead's bold and code are kept, and a link reads as its name", () => {
  assert.deepEqual(
    spansOf("**Faster CI is done.** A push runs only `check`, see [the run](https://x.y/1)."),
    [
      { text: "Faster CI is done.", look: "strong" },
      { text: " A push runs only " },
      { text: "check", look: "code" },
      { text: ", see " },
      { text: "the run" },
      { text: "." },
    ],
  );
  assert.equal(
    plain("**Warm** (2700K) `dims`, *cool* does not"),
    "Warm (2700K) dims, cool does not",
  );
  assert.deepEqual(spansOf("plain"), [{ text: "plain" }]);
});

test("the drawer rises a page wide, never over status, as board 07 places it in each pose", () => {
  const column = { top: 0, right: 84, bottom: 34, left: 0 };

  const room = (width: number, height: number, insets = column) => ({
    size: { width, height },
    insets,
    regular: false,
    occlusions: [],
  });

  assert.deepEqual(
    drawerPlace(room(466, 678)),
    { x: 0, width: 466, top: 68, leading: 24, trailing: 98 },
    "cover, upright: full width under the column, its content clear of the status",
  );
  assert.deepEqual(
    drawerPlace(room(951, 669)),
    { x: 149, width: 653, top: 36, leading: 24, trailing: 24 },
    "open, upright: centered, short of the column",
  );
  assert.deepEqual(
    drawerPlace(room(678, 466)),
    { x: 0, width: 594, top: 36, leading: 24, trailing: 24 },
    "cover, on its side: the page, beside the column",
  );
  assert.deepEqual(
    drawerPlace(room(669, 951, { top: 82, right: 0, bottom: 34, left: 0 })),
    { x: 0, width: 669, top: 118, leading: 24, trailing: 24 },
    "open, on its side: full width, under the status band",
  );
  assert.deepEqual(
    drawerPlace(room(678, 466, { ...column, right: 0, left: 84 })),
    { x: 84, width: 594, top: 36, leading: 24, trailing: 24 },
    "the column on the other side",
  );
});

test("worker operations omit messages and launches, and later replies are attributed to the main agent", () => {
  const worker = detailOf("ch_trip").workers[0];
  assert.ok(worker);
  assert.deepEqual(
    operationsOf(worker.steps, false, 6).rows.map((row) => row.kind),
    ["web", "search"],
  );
  const at = "2026-12-06T23:04:11.000Z";
  const reply = { from: "chex" as const, text: "That check doesn't block release.", at };

  const turns = [
    { ...reply, at: "2026-12-06T23:03:00.000Z" },
    { ...reply, from: "me" as const },
    { ...reply, via: { kind: "channel" as const, id: "ch_other", name: "Other", forwarded: true } },
    reply,
  ];

  assert.deepEqual(repliesAfter(turns, worker.end), [reply]);
  assert.deepEqual(repliesAfter(turns, undefined), []);
});
