import assert from "node:assert/strict";
import test from "node:test";

import { Channel } from "../src/live/channels";
import { activityOf, leadOf, progressOf, resourceOf, updatesOf } from "../src/live/drawer";
import { taskTitle, tasksOf, workLineOf } from "../src/live/task-list";
import { Work, WorkDetail } from "../src/live/work";
import { nth } from "./nth";

const at = "2026-12-09T12:00:00Z";

const work = Work.parse({
  id: "tk_trip",
  subject: "Plan a trip",
  sessionId: "hs_trip",
  channelId: "ch_travel",
  workspace: null,
  status: "open",
  runState: "working",
  line: "First draft ready",
  doing: "Checking fares",
  steps: [
    { title: "Pick dates", status: "completed" },
    { title: "Book train", status: "in_progress" },
  ],
  description: "Find a morning train.",
  preview: null,
  createdAt: at,
  updatedAt: at,
  dismissedAt: null,
  completedAt: null,
});

test("only actual tasks appear alongside one another after the channel split", () => {
  const project = Channel.parse({
    id: work.channelId,
    kind: "channel",
    workspace: null,
    session: "hs_project",
    name: "Travel",
    archived: false,
    bindings: [],
    updatedAt: at,
  });

  const { now, earlier } = tasksOf([
    project,
    work,
    Work.parse({ ...work, id: "tk_closed", status: "completed" }),
    Work.parse({ ...work, id: "tk_ready", status: "ready", runState: "idle" }),
    Work.parse({ ...work, id: "tk_question", status: "needs_input" }),
    Work.parse({
      ...work,
      id: "tk_suggested",
      status: "suggested",
      sessionId: null,
      runState: "none",
    }),
  ]);

  assert.deepEqual(
    now.map((one) => one.word),
    ["Needs input", "Working", "Ready", "Suggested"],
  );
  assert.deepEqual(
    earlier.map((one) => one.word),
    ["Done"],
  );
  assert.equal(nth(now, 1).preview, "Checking fares");
  assert.equal(nth(now, 1).share, 0.5);
  assert.equal(taskTitle({ ...work, status: "dismissed" }).word, "Dismissed");
  assert.equal(taskTitle(Work.parse({ ...work, runState: "cut" })).word, "Stopped");
});

test("the drawer shows task steps, open questions and updates even when their IDs overlap", () => {
  const detail = WorkDetail.parse({
    version: 1,
    task: work,
    live: {
      state: "working",
      running: true,
      at,
      since: at,
      line: "",
      agents: { working: 0, total: 0 },
    },
    asks: [{ id: "1", question: "Any time?", options: [], multiple: false }],
    updates: [
      { id: "1", kind: "created", text: "Created", source: null, at },
      { id: "2", kind: "note", text: "Dates confirmed", source: null, at },
    ],
    workers: [],
    activity: [{ at, kind: "web", text: "Train times", state: "running" }],
    resources: [],
  });

  assert.equal(leadOf(detail)?.text, work.description);
  assert.deepEqual(progressOf(detail).bar, ["done", "running"]);
  assert.deepEqual(workLineOf(detail), { doing: ["Checking fares"], workers: 0 });
  assert.equal(activityOf(detail, 3).rows[0]?.text, "Train times");
  const updates = updatesOf(detail, new Date(at));
  assert.deepEqual(
    updates.map(({ text }) => text),
    ["Any time?", "Dates confirmed", "Created"],
  );
  assert.equal(new Set(updates.map(({ id }) => id)).size, updates.length);
});

test("task resources distinguish internal links, public pages, uploads and unavailable attachments", () => {
  const file = { title: "Map", kind: "image/png", subtitle: null, id: "1", at };

  const link = (url: string) => resourceOf({ ...file, source: "link", url }).target;

  assert.deepEqual(link("chex://task/tk_trip"), { drawer: "tk_trip" });
  assert.deepEqual(link("chex://channel/ch_travel"), { drawer: "ch_travel" });
  assert.deepEqual(link("https://example.com"), { url: "https://example.com" });
  assert.equal(link("file:///tmp/local"), undefined);
  assert.deepEqual(resourceOf({ ...file, source: "upload", url: "/uploads/map" }).target, {
    upload: "map",
    picture: true,
  });
  assert.equal(
    resourceOf({ ...file, source: "attachment", url: "/sessions/hs_trip/attachments/map" }).target,
    undefined,
  );
});
