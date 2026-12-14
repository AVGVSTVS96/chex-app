import assert from "node:assert/strict";
import test from "node:test";

import { Channel } from "../src/live/channels";
import { conversationKey } from "../src/live/read";
import { threadId, threadRoute } from "../src/live/sidebar";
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

test("task links use the durable id, not an agent or session", () => {
  assert.equal(threadId(task.id), task.id);
  assert.equal(threadId(old.id), old.id);
  assert.equal(threadId(old.session), null);
  assert.equal(threadId("a_seed"), null);
  assert.deepEqual(threadRoute(task.id), { pathname: "/tasks", params: { task: task.id } });
  assert.deepEqual(threadRoute(old.id), { pathname: "/chat", params: { channel: old.id } });
});

test("a task and a channel with the same title or session never share drafts", () => {
  const same = { ...task, subject: old.name, sessionId: old.session };
  assert.notEqual(conversationKey(same), conversationKey(old));
});
