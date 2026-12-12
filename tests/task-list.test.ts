import assert from "node:assert/strict";
import test from "node:test";

import { Channel } from "../src/live/channels";
import { activityOf, leadOf, progressOf, resourceOf, updatesOf } from "../src/live/drawer";
import { taskAttempt, taskProjects, taskTitle, tasksOf, workLineOf } from "../src/live/task-list";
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

test("only actual tasks appear alongside one another after the channel split", () => {
  const { now, earlier } = tasksOf(
    [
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
    ],
    [project],
  );

  assert.deepEqual(
    now.map((one) => one.word),
    ["Needs input", "Working", "Ready", "Suggested"],
  );
  assert.deepEqual(
    earlier.map((one) => one.word),
    ["Done"],
  );
  assert.equal(nth(now, 1).preview, "Checking fares");
  assert.equal(nth(now, 1).project, "Travel");
  assert.equal(nth(earlier, 0).project, "Travel");
  assert.equal(taskTitle({ ...work, status: "dismissed" }).word, "Dismissed");
  assert.equal(taskTitle(Work.parse({ ...work, runState: "cut" })).word, "Stopped");
});

const listed = (item: Work, channels: Channel[]) => nth(tasksOf([item], channels).now, 0);

test("task ownership follows channel IDs across renames and archives, independently of steps", () => {
  const renamed = { ...project, name: "Trains", archived: true };
  const sameName = Channel.parse({ ...project, id: "ch_other" });
  const row = listed(work, [sameName, renamed]);

  assert.equal(row.project, "Trains");
  assert.equal(listed(work, [sameName]).project, "Project unavailable");
  assert.equal(listed({ ...work, channelId: null }, [project]).project, "Standalone");
  assert.equal(taskTitle(renamed).word, "Archived");
  assert.deepEqual(listed({ ...work, steps: [] }, [sameName, renamed]), {
    ...row,
    item: { ...work, steps: [] },
  });
});

test("new tasks follow the active project until a destination is chosen", () => {
  const general = Channel.parse({ ...project, id: "ch_general", kind: "general" });
  const closed = Channel.parse({ ...project, id: "ch_old", archived: true });
  const legacy = Channel.parse({ ...project, id: "ch_legacy", workspace: undefined });
  const channels = [general, closed, legacy, project];

  assert.deepEqual(taskProjects(channels, project.id), {
    projects: [project],
    destination: project.id,
    unavailable: false,
  });
  assert.equal(taskProjects(channels, null).destination, "standalone");
  assert.equal(taskProjects(channels, closed.id).destination, "standalone");
  assert.equal(taskProjects(channels, project.id, "standalone").destination, "standalone");
  assert.equal(taskProjects(channels, null, project.id).destination, project.id);
  assert.deepEqual(taskProjects(channels, null, closed.id), {
    projects: [project],
    destination: closed.id,
    unavailable: true,
  });
});

test("only a retry in the same project reuses a task creation key", () => {
  const first = taskAttempt(work.subject, project.id);

  assert.equal(taskAttempt(work.subject, project.id, first).key, first.key);
  assert.notEqual(taskAttempt(work.subject, undefined, first).key, first.key);
  assert.notEqual(taskAttempt("Book train", project.id, first).key, first.key);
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

test("task resources distinguish internal links, public pages and uploads", () => {
  const file = { title: "Map", kind: "image/png", subtitle: null, id: "1", at };

  const link = (url: string) => resourceOf({ ...file, source: "link", url }).target;

  assert.deepEqual(link("chex://task/tk_trip"), { drawer: "tk_trip" });
  assert.deepEqual(link("chex://channel/ch_travel"), { drawer: "ch_travel" });
  assert.equal(link("chex://channel/tk_trip"), undefined);
  assert.equal(link("chex://task/tk_trip/chat"), undefined);
  assert.deepEqual(link("https://example.com"), { url: "https://example.com" });
  assert.equal(link("file:///tmp/local"), undefined);
  assert.equal(link("/sessions/hs_trip/attachments/map"), undefined);
  assert.deepEqual(resourceOf({ ...file, source: "upload", url: "/uploads/map" }).target, {
    upload: "map",
    picture: true,
  });
});

test("received files open from the session that received them and only images have thumbnails", () => {
  const url = "/sessions/hs_previous/attachments/map%20of%2Ftown";

  const file = {
    id: "1",
    source: "attachment",
    title: "Map.png",
    kind: "image/png",
    url,
    subtitle: null,
    at,
  } as const;

  assert.deepEqual(resourceOf(file), {
    name: "Map.png",
    note: "image/png",
    target: { attachment: url, picture: true },
  });
  assert.deepEqual(resourceOf({ ...file, kind: "application/pdf" }).target, {
    attachment: url,
    picture: false,
  });
});

test("only session attachment paths can be used for an authenticated preview", () => {
  for (const url of [
    "https://example.com/sessions/hs_trip/attachments/map",
    "//example.com/sessions/hs_trip/attachments/map",
    "/uploads/map",
    "/sessions/other/attachments/map",
    "/sessions/hs_trip/files/map",
    "/sessions/hs_trip/attachments/",
    "/sessions/hs_trip/attachments/..",
    "/sessions/hs_trip/attachments/%2e%2e",
    "/sessions/hs_trip/attachments/.%2E",
    "/sessions/hs_trip/attachments/../files/map",
    "/sessions/hs_trip/attachments/map?download",
    "/sessions/hs_trip/attachments/map#name",
    "/sessions/hs_trip/attachments/map%xy",
  ]) {
    const item = resourceOf({
      id: "1",
      title: "Map",
      kind: "image/png",
      subtitle: null,
      at,
      source: "attachment",
      url,
    });

    assert.equal(item.target, undefined, url);
    assert.equal(item.note, "Preview unavailable");
  }
});
