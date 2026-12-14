import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate as settle } from "node:timers/promises";

import { RefusedError } from "../src/chex/client";
import { Channel } from "../src/live/channels";
import { createDrafts } from "../src/live/drafts";
import { conversationKey, sharedRead, writeTarget } from "../src/live/read";
import { selectionOf, step, threadId } from "../src/live/sidebar";

const general = Channel.parse({
  id: "ch_general",
  name: "General",
  kind: "general",
  session: "hs_general",
  workspace: null,
  archived: false,
  updatedAt: "",
});

const project = Channel.parse({
  ...general,
  id: "ch_garden",
  kind: "channel",
  session: "hs_garden",
  name: "Garden",
  workspace: "garden",
});

test("selecting a project closes the sidebar and puts Chat and the selected row on one channel", () => {
  const opened = step(
    { mode: "closed", selected: null, thread: threadId("ch_trip") },
    { to: "show", open: true },
  );

  const chosen = step(opened, { to: "select", id: project.id });
  assert.equal(chosen.mode, "closed");
  assert.equal(chosen.thread, null);
  assert.equal(step(chosen, { to: "thread", id: project.id }).thread, null);
  const linked = step(chosen, { to: "thread", id: threadId("tk_garden") });
  const hidden = step(linked, { to: "enable", enabled: false });
  assert.equal(step(hidden, { to: "enable", enabled: true }).thread, linked.thread);
  assert.equal(selectionOf([general, project], chosen.selected).channel, project);
  assert.equal(
    selectionOf([general, { ...project, archived: true }], chosen.selected).channel,
    general,
  );
  const away = step(opened, { to: "enable", enabled: false });
  assert.equal(step(away, { to: "show", open: true }).mode, "disabled");
  assert.equal(step(away, { to: "enable", enabled: true }).mode, "closed");
});

test("archived topics open their own thread even if the last selected project was just archived", () => {
  const archived = { ...project, archived: true };
  const legacy = Channel.parse({ ...archived, id: "ch_old", workspace: undefined });
  const channels = [general, archived, legacy];
  const listed = selectionOf(channels, project.id);

  assert.deepEqual(listed.named, []);

  const opened = step(
    { mode: "open", selected: project.id, thread: null },
    { to: "archive", id: archived.id },
  );

  assert.deepEqual(opened, { mode: "closed", selected: null, thread: archived.id });
  assert.equal(channels.find((one) => one.id === opened.thread)?.session, project.session);
});

test("both composers share a draft, only text survives restart, and a fresh session starts empty", () => {
  let saved: Record<string, string> | undefined;

  const drafts = createDrafts({ [conversationKey(project)]: "unfinished" }, (texts) => {
    saved = texts;
  });

  const chat = conversationKey(project);
  const thread = conversationKey({ ...project });
  assert.equal(drafts.read(thread).text, "unfinished");
  const reply = { id: "1", text: "Plant now?", from: "chex" as const };
  const media = [{ uri: "file:///rose.jpg", kind: "photo" as const, type: "image/jpeg" }];
  drafts.change(thread, { text: "Yes", media, reply });
  assert.deepEqual(drafts.read(chat), { text: "Yes", media, reply });
  assert.deepEqual(saved, { [chat]: "Yes" });
  const next = conversationKey(Channel.parse({ ...project, session: "hs_next" }));
  assert.deepEqual(drafts.read(next), { text: "", media: [], reply: null });
  drafts.clear(thread);
  assert.deepEqual(drafts.read(chat), { text: "", media: [], reply: null });
  assert.deepEqual(saved, {});
});

test("an old directory snapshot cannot send to a different session", () => {
  const current = Channel.parse({
    ...project,
    session: "hs_next",
  });

  const chat = {
    session: current.session,
    version: 1,
    total: 0,
    sends: true,
    turns: [],
    waiting: [],
  };

  assert.equal(writeTarget(project, chat), null);
  assert.equal(writeTarget(current, undefined), null);
  assert.deepEqual(writeTarget(current, chat), {
    id: project.id,
    session: current.session,
    run: 0,
  });
});

test("a single poll serves two readers and stops when both are hidden, retaining the mounted view's snapshot", async () => {
  const next = Promise.withResolvers<{ version: number }>();
  const waiting = Promise.withResolvers<{ version: number }>();
  const calls: { after: number | undefined; signal: AbortSignal }[] = [];

  const feed = sharedRead(async (_id: string, after, signal) => {
    calls.push({ after, signal });

    return await (after === undefined ? next.promise : waiting.promise);
  });

  const scope = conversationKey(project);
  const fresh = conversationKey(Channel.parse({ ...project, session: "hs_next" }));
  const events: string[] = [];

  const left = feed.subscribe(scope, () => {
    events.push("left");
  });

  const right = feed.subscribe(scope, () => {
    events.push("right");
  });

  const hideLeft = feed.watch(scope, project.id);
  const hideRight = feed.watch(scope, project.id);
  assert.equal(calls.length, 1);
  next.resolve({ version: 3 });
  await settle();
  assert.deepEqual(events, ["left", "right"]);
  assert.deepEqual(
    calls.map(({ after }) => after),
    [undefined, 3],
  );
  assert.equal(feed.snapshot(fresh).value, undefined);
  hideLeft?.();
  assert.equal(calls.at(-1)?.signal.aborted, false);
  hideRight?.();
  assert.equal(calls.at(-1)?.signal.aborted, true);
  waiting.resolve({ version: 4 });
  await settle();
  assert.deepEqual(feed.snapshot(scope), { state: "waiting", value: { version: 3 } });
  left();
  assert.equal(feed.snapshot(scope).value?.version, 3);
  right();
  assert.equal(feed.snapshot(scope).value, undefined);
});

test("a late cache read cannot roll back the server's current channel list", async () => {
  const cache = Promise.withResolvers<{ version: number }>();
  const poll = Promise.withResolvers<{ version: number }>();

  const read = sharedRead(
    async (_id: string, after) => (after === undefined ? { version: 2 } : await poll.promise),
    {
      load: async () => await cache.promise,
      save: () => {},
    },
  );

  const unmount = read.subscribe("channels", () => {});
  const stop = read.watch("channels", "channels");
  await settle();
  cache.resolve({ version: 1 });
  await settle();
  assert.deepEqual(read.snapshot("channels"), { value: { version: 2 }, state: "current" });
  stop?.();
  unmount();
});

test("missing linked tasks stop polling and cannot come back from a stale cache", async () => {
  const cache = Promise.withResolvers<{ version: number }>();

  const feed = sharedRead(
    async (_id: string): Promise<{ version: number }> => {
      throw new RefusedError("Gone", 404);
    },
    { load: async () => await cache.promise, save: () => {} },
  );

  const remove = feed.subscribe("tk_old", () => {});
  const hide = feed.watch("tk_old", "tk_old");
  await settle();
  cache.resolve({ version: 1 });
  await settle();
  assert.deepEqual(feed.snapshot("tk_old"), { state: "missing" });
  hide?.();
  remove();
});
