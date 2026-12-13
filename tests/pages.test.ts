import assert from "node:assert/strict";
import test from "node:test";

import { Channel } from "../src/live/channels";
import { draftKey } from "../src/live/drafts";
import { conversationKey } from "../src/live/read";
import { taskFor, taskTarget } from "../src/live/task-selection";
import { TaskRow } from "../src/live/tasks";
import { Work } from "../src/live/work";

const old = Channel.parse({
  id: "ch_lamp",
  session: "hs_lamp",
  name: "Porch lamp",
  kind: "channel",
  status: null,
  archived: false,
  updatedAt: "",
  bindings: [],
});

const task = Work.parse({
  id: "tk_lamp",
  subject: "Lamp",
  description: null,
  channelId: "ch_house",
  workspace: null,
  sessionId: "hs_new",
  status: "open",
  runState: "working",
  line: null,
  doing: null,
  steps: [],
  preview: null,
  createdAt: "",
  updatedAt: "",
  completedAt: null,
  dismissedAt: null,
});

const resolve = (id?: string) => taskFor([old, task], taskTarget(id, undefined), undefined);

test("no automatic selection, even when the screen can show two pages", () => {
  assert.equal(resolve(), undefined);
  assert.equal(resolve("hs_missing"), undefined);
});

test("tabs open by ID, Calls can link by session and the task survives a restart", () => {
  assert.equal(resolve("hs_lamp"), old);
  assert.equal(resolve("ch_lamp"), old);
  assert.equal(resolve("tk_lamp"), task);
  assert.equal(resolve("hs_new"), task);
  assert.equal(resolve("ch_house"), undefined);
  const restarted = { ...task, sessionId: old.session };
  assert.equal(taskFor([restarted], taskTarget(task.id, undefined), undefined), restarted);
});

test("Calls can still open an old session or agent after the server separates channels from tasks", () => {
  const migrated = { ...old, workspace: null };

  const session = TaskRow.parse({
    id: old.session,
    app: "voice",
    name: old.name,
    place: "",
    state: "idle",
    running: false,
    line: "",
    since: "",
    at: "",
    track: [],
    agents: [{ id: "a_seed", label: "Seeds", state: "done" }],
  });

  assert.equal(taskFor([task], taskTarget(old.session), undefined, [migrated]), migrated);
  assert.equal(taskFor([task], taskTarget(undefined, "a_seed"), [session], [migrated]), migrated);

  const fresh = Channel.parse({
    ...migrated,
    session: "hs_astra",
    previousSessions: [old.session],
  });

  assert.equal(taskFor([], taskTarget(old.session), undefined, [fresh]), fresh);
  assert.equal(taskFor([], taskTarget(undefined, "a_seed"), [session], [fresh]), fresh);
  assert.equal(taskFor([], taskTarget("hs_unrelated"), undefined, [fresh]), undefined);

  const restored = Work.parse({ ...task, previousSessions: [old.session] });
  assert.equal(taskFor([restored], taskTarget(old.session), undefined, [fresh]), restored);
  assert.equal(taskFor([restored], taskTarget(undefined, "a_seed"), [session], [fresh]), restored);
  assert.equal(taskFor([restored], taskTarget(fresh.id), undefined, [fresh]), fresh);
});

test("a restarted task inherits its last draft only under the same task ID", () => {
  const restarted = Work.parse({ ...task, previousSessions: [old.session, "hs_first"] });
  assert.equal(draftKey(restarted).previous, conversationKey(task, old.session));
  assert.notEqual(draftKey(restarted).previous, conversationKey(old));
});
