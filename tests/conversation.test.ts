import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate as settle } from "node:timers/promises";

import { RefusedError } from "../src/chex/client";
import { Channel } from "../src/live/channels";
import { createComposerStorage } from "../src/live/composer-storage";
import { NEW_TASK } from "../src/live/drafts";
import { createOutbox } from "../src/live/outbox";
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

test("the selected question stays with its Chat thread when the tab remounts", () => {
  const id = threadId("tk_water");

  const selected = step(
    { mode: "closed", selected: null, thread: null },
    { to: "thread", id, ask: "hs_water:19" },
  );

  const hidden = step(selected, { to: "enable", enabled: false });
  const visible = step(hidden, { to: "enable", enabled: true });
  assert.deepEqual(visible.reveal, { visit: 1, ask: "hs_water:19" });
  assert.deepEqual(step(visible, { to: "thread", id, ask: "hs_water:4" }).reveal, {
    visit: 2,
    ask: "hs_water:4",
  });
  assert.equal(step(visible, { to: "thread", id: null }).reveal, undefined);
  assert.equal(step(visible, { to: "select", id: project.id }).reveal, undefined);
});

const storage = () => {
  let saved: string | null = null;
  const files = new Set<string>();
  let warnings = 0;

  return {
    read: () => saved,
    save: (json: string) => {
      saved = json;
    },
    edit: async (json: string) => {
      saved = json;
    },
    mediaDirectory: "file:///previous/Media/",
    files,
    prune: (used: Set<string>) => {
      for (const uri of files) {
        if (!used.has(uri)) {
          files.delete(uri);
        }
      }
    },
    warn: () => {
      warnings += 1;
    },
    warnings: () => warnings,
  };
};

const photo = {
  uri: "file:///previous/Media/rose.jpg",
  kind: "photo" as const,
  type: "image/jpeg",
};

const video = {
  uri: "file:///previous/Media/film.mov",
  kind: "video" as const,
  type: "video/quicktime",
};

const reply = { id: "1", text: "Plant now?", from: "chex" as const };
const blank = { text: "", media: [], reply: null };

test("both composers share the old text draft and restore the whole draft after an app update", () => {
  const disk = storage();
  const chat = conversationKey(project);
  const thread = conversationKey({ ...project });
  const legacy = { [chat]: "unfinished" };
  const { drafts } = createComposerStorage(disk, legacy);
  assert.equal(drafts.read(thread).text, "unfinished");

  drafts.change(thread, { text: "Yes" });
  drafts.change(thread, { reply });
  drafts.change(thread, { media: [photo, video] });
  assert.deepEqual(drafts.read(chat), { text: "Yes", media: [photo, video], reply });

  disk.mediaDirectory = "file:///current/Media/";
  const rose = { ...photo, uri: "file:///current/Media/rose.jpg" };
  const film = { ...video, uri: "file:///current/Media/film.mov" };
  disk.files.add(rose.uri);
  disk.files.add(film.uri);
  disk.files.add("file:///current/Media/orphan.mov");

  const reopened = createComposerStorage(disk, legacy).drafts;
  assert.deepEqual(reopened.read(chat), { text: "Yes", media: [rose, film], reply });
  assert.deepEqual(disk.files, new Set([rose.uri, film.uri]));
  const next = conversationKey(Channel.parse({ ...project, session: "hs_next" }));
  assert.deepEqual(reopened.read(next), blank);
  reopened.change(thread, { media: [film], reply: null });
  assert.deepEqual(disk.files, new Set([film.uri]));
  reopened.clear(thread);
  assert.deepEqual(createComposerStorage(disk, legacy).drafts.read(chat), blank);
  assert.equal(disk.files.size, 0);
});

test("a reply with no text or an attachment by itself survives restart", () => {
  const disk = storage();
  const { drafts } = createComposerStorage(disk, {});
  drafts.change("chat", { reply });
  drafts.change("thread", { media: [video] });
  const restored = createComposerStorage(disk, {}).drafts;
  assert.deepEqual(restored.read("chat"), { ...blank, reply });
  assert.deepEqual(restored.read("thread"), { ...blank, media: [video] });
});

test("even before the composer clears, a sent draft is durably in the outbox alone", async () => {
  const disk = storage();
  const scope = conversationKey(project);
  const { drafts, saveOutbox } = createComposerStorage(disk, {});
  const send = Promise.withResolvers<undefined>();

  const outbox = createOutbox(
    async () => {
      await send.promise;
    },
    {},
    saveOutbox,
  );

  disk.files.add(photo.uri);
  drafts.change(scope, { text: "Yes", reply, media: [photo] });

  const pending = outbox.send(scope, {
    id: project.id,
    session: project.session,
    text: "Yes",
    replyTo: reply,
    media: [photo],
  });

  const reopened = createComposerStorage(disk, {});
  assert.deepEqual(reopened.drafts.read(scope), blank);
  assert.deepEqual(reopened.savedOutbox[scope], outbox.read(scope));

  drafts.clear(scope);
  drafts.change(scope, { text: "next draft" });
  assert.ok(disk.files.has(photo.uri));
  send.resolve(undefined);
  await pending;
  assert.equal(disk.files.size, 0);
  assert.equal(createComposerStorage(disk, {}).drafts.read(scope).text, "next draft");
});

test("a failed storage write preserves the draft and prevents posting", () => {
  const disk = storage();
  const scope = conversationKey(project);
  const { drafts, saveOutbox } = createComposerStorage(disk, {});
  const outbox = createOutbox(async () => assert.fail("must not post"), {}, saveOutbox);
  disk.files.add(photo.uri);
  drafts.change(scope, { reply, media: [photo] });
  disk.save = () => {
    throw new Error("disk full");
  };

  assert.equal(
    outbox.send(scope, {
      id: project.id,
      session: project.session,
      text: "",
      replyTo: reply,
      media: [photo],
    }),
    undefined,
  );
  assert.equal(disk.warnings(), 1);
  assert.deepEqual(outbox.read(scope), []);
  assert.deepEqual(createComposerStorage(disk, {}).drafts.read(scope), {
    ...blank,
    reply,
    media: [photo],
  });
  assert.ok(disk.files.has(photo.uri));
});

test("discarding a restored failed send releases only attachments no draft still needs", async () => {
  const disk = storage();
  const scope = conversationKey(project);
  const first = createComposerStorage(disk, {});
  const outbox = createOutbox(async () => ({ why: "Offline", again: true }), {}, first.saveOutbox);
  first.drafts.change(scope, { media: [photo, video] });
  first.drafts.change("other", { media: [video] });

  await outbox.send(scope, {
    id: project.id,
    session: project.session,
    text: "",
    media: [photo, video],
  });

  disk.mediaDirectory = "file:///current/Media/";
  disk.files.add("file:///current/Media/rose.jpg");
  disk.files.add("file:///current/Media/film.mov");
  const restored = createComposerStorage(disk, {});

  const next = createOutbox(
    async () => assert.fail("must not replay automatically"),
    restored.savedOutbox,
    restored.saveOutbox,
  );

  const [sent] = next.read(scope);
  assert.ok(sent);
  assert.deepEqual(
    sent.media.map(({ uri }) => uri),
    [...disk.files],
  );
  next.discard(scope, sent.key);
  assert.deepEqual(disk.files, new Set(["file:///current/Media/film.mov"]));
  restored.drafts.clear("other");
  assert.equal(disk.files.size, 0);
});

test("an unreadable pending message does not hide a sibling or delete files", () => {
  const disk = storage();

  const pending = {
    id: project.id,
    session: project.session,
    text: "test",
    key: "app-key",
    media: [photo],
  };

  const broken = { text: "interrupted", media: [video] };
  disk.save(JSON.stringify({ drafts: { old: blank }, outbox: { chat: [broken, pending] } }));
  disk.files.add(video.uri);
  disk.files.add(photo.uri);
  const restored = createComposerStorage(disk, {});
  assert.deepEqual(restored.savedOutbox.chat, [pending]);
  restored.drafts.change("old", { text: "recovered" });
  assert.equal(disk.files.size, 2);
  assert.match(disk.read() ?? "", /interrupted/u);
  assert.deepEqual(createComposerStorage(disk, {}).savedOutbox.chat, [pending]);
});

test("when metadata cannot be read, leave it and its attachments untouched", () => {
  const disk = storage();
  disk.save("{");
  disk.files.add(photo.uri);
  const store = createComposerStorage(disk, {});
  store.drafts.change("scope", { text: "my message" });
  assert.equal(store.saveOutbox({}), false);
  assert.equal(disk.read(), "{");
  assert.ok(disk.files.has(photo.uri));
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

test("a new task keeps its prompt and original creation key across a lost response and restart", () => {
  const device = storage();
  const launch = () => createComposerStorage(device, {}).drafts;
  launch().change(NEW_TASK, { text: " Find a hotel " });
  const sent = launch().startTask();
  assert.equal(sent?.prompt, "Find a hotel");
  assert.ok(sent?.key);
  const next = launch();
  assert.deepEqual(next.startTask(), sent);
  next.change(NEW_TASK, { text: "Find a hotel in Paris" });
  assert.notEqual(next.startTask()?.key, sent.key);
  next.clear(NEW_TASK);
  assert.equal(launch().startTask(), undefined);
});

test("a failed local save leaves the new task editable and prevents submitting it", () => {
  const device = storage();

  const { drafts } = createComposerStorage(
    {
      ...device,
      save: () => {
        throw new Error("Full");
      },
    },
    {},
  );

  drafts.change(NEW_TASK, { text: "Keep this" });
  assert.equal(drafts.startTask(), undefined);
  assert.equal(drafts.read(NEW_TASK).text, "Keep this");
  assert.equal(device.warnings(), 1);
});
