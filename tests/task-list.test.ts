import assert from "node:assert/strict";
import test from "node:test";

import { Channel } from "../src/live/channels";
import { asksOf, leadOf, progressOf, resourceOf, timelineOf } from "../src/live/drawer";
import {
  activityGroups,
  running,
  selectedTask,
  taskTitle,
  tasksOf,
  activeWork,
} from "../src/live/task-list";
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
  createdAt: at,
  updatedAt: at,
  dismissedAt: null,
  completedAt: null,
});

test("the confirmed task opens while its first list update still shows an unstarted brief", () => {
  const early = { ...work, sessionId: null };
  assert.equal(selectedTask([early], work), work);
  assert.equal(selectedTask(undefined, work), work);
  assert.equal(selectedTask([early], { id: work.id }), early);
  const live = { ...work, doing: "Checking fares again" };
  assert.equal(selectedTask([live], work), live);
  assert.equal(selectedTask([live], { id: "tk_other" }), undefined);
});

const project = Channel.parse({
  id: work.channelId,
  kind: "channel",
  workspace: null,
  session: "hs_project",
  name: "Travel",
  archived: false,
  updatedAt: at,
});

test("only actual tasks appear alongside one another after the channel split", () => {
  const { now, suggestions, earlier } = tasksOf(
    [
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
    ["Needs input", "Working", "Ready"],
  );
  assert.deepEqual(
    earlier.map((one) => one.word),
    ["Done"],
  );
  assert.equal(nth(suggestions, 0).preview, work.description);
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
  assert.equal(listed(work, [sameName]).project, undefined);
  assert.equal(listed({ ...work, channelId: null }, [project]).project, undefined);
  assert.equal(taskTitle(renamed).word, "Archived");
  assert.deepEqual(listed({ ...work, steps: [] }, [sameName, renamed]), {
    ...row,
    item: { ...work, steps: [] },
  });
});

test("dismissed work stays in Earlier even if it never started", () => {
  const dismissed = Work.parse({ ...work, status: "dismissed", runState: "idle" });

  const suggestion = Work.parse({
    ...dismissed,
    id: "tk_other",
    sessionId: null,
    runState: "none",
  });

  const { now, suggestions, earlier } = tasksOf([dismissed, suggestion], [project]);

  assert.deepEqual(now, []);
  assert.deepEqual(suggestions, []);
  assert.deepEqual(
    earlier.map(({ item }) => item),
    [dismissed, suggestion],
  );
  assert.equal(nth(earlier, 0).word, "Dismissed");
});

test("a suggestion can have evidence without steps or a session", () => {
  const detail = WorkDetail.parse({
    version: 1,
    task: {
      ...work,
      status: "suggested",
      sessionId: null,
      runState: "none",
      steps: [],
      updatedAt: "2026-12-09T15:00:00Z",
    },
    asks: [],
    updates: [
      { id: "1", kind: "created", text: "Created", source: null, at },
      { id: "2", kind: "note", text: "The morning train is full.", source: "Timetable", at },
    ],
    workers: [],
    activity: [],
    resources: [],
  });

  assert.equal(leadOf(detail)?.at, at);
  assert.equal(progressOf(detail).steps.length, 0);
  const updates = timelineOf(detail, new Date(at)).rows;
  assert.equal(updates.length, 1);
  assert.match(nth(updates, 0).note, /Timetable/u);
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
  assert.deepEqual(activeWork(detail.task, []), { doing: ["Checking fares"], workers: 0 });
  const { rows } = timelineOf(detail, new Date(at));
  assert.deepEqual(
    asksOf(detail).map((ask) => ask.question),
    ["Any time?"],
  );
  assert.deepEqual(
    rows.map((row) => [row.text, row.rows.map((step) => step.text), row.current]),
    [
      ["", ["Train times"], true],
      ["Dates confirmed", [], false],
    ],
  );
});

test("task resources distinguish internal links, public pages and uploads", () => {
  const file = { title: "Map", kind: "image/png", subtitle: null, id: "1", at };

  const link = (url: string) => resourceOf({ ...file, source: "link", url }).target;

  assert.deepEqual(link("chex://task/tk_trip"), { url: "chex://task/tk_trip" });
  assert.deepEqual(link("chex://channel/ch_travel"), { url: "chex://channel/ch_travel" });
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

test("a pending decision doesn't hide ongoing execution or its Stop action", () => {
  const task = Work.parse({ ...work, status: "needs_input" });
  assert.equal(taskTitle(task).sign, "needs");
  assert.equal(running(task), true);
  assert.equal(running({ ...task, status: "completed" }), false);
  assert.equal(
    running(
      Channel.parse({
        ...project,
        live: {
          state: "needs",
          running: false,
          agents: { working: 1, total: 1 },
          at,
          since: at,
          line: "",
        },
      }),
    ),
    true,
  );
});

test("General groups open tasks by project, answered ones last, and project activity excludes unrelated work", () => {
  const general = Channel.parse({ ...project, id: "ch_general", kind: "general", name: "General" });

  const items = [
    work,
    Work.parse({ ...work, id: "tk_ready", status: "ready", runState: "idle" }),
    Work.parse({ ...work, id: "tk_ask", channelId: null, status: "needs_input" }),
    Work.parse({ ...work, id: "tk_done", status: "completed" }),
    Work.parse({ ...work, id: "tk_idle", runState: "idle" }),
    Work.parse({ ...work, id: "tk_idea", sessionId: null, status: "suggested" }),
  ];

  const groups = (owner: Channel) =>
    activityGroups(owner, items, [general, project]).map(([id, lines]) => [
      id,
      lines.map((line) => line.item.id),
    ]);

  assert.deepEqual(groups(general), [
    [null, ["tk_ask"]],
    [project.id, ["tk_trip", "tk_ready", "tk_idle"]],
  ]);
  assert.deepEqual(groups(project), [[project.id, ["tk_trip", "tk_ready", "tk_idle"]]]);
});
