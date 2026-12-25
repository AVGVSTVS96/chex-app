import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate as settle } from "node:timers/promises";

import { ChannelId } from "../src/live/channels";
import { deliveryNote, freshRequest, newKey, pendingText, quoteOf, said } from "../src/live/chat";
import type { Sent } from "../src/live/chat";
import { linesOf } from "../src/live/general";
import { Shared } from "../src/live/media";
import { createOutbox, startingFresh } from "../src/live/outbox";
import type { SavedOutbox } from "../src/live/outbox";
import { Chat, SessionId, WorkId } from "../src/live/tasks";
import { threadOf } from "../src/live/thread";

const chat = (turns: Chat["turns"], waiting: Chat["waiting"] = [], total = turns.length): Chat => ({
  version: 1,
  sends: true,
  total,
  turns,
  waiting,
});

const asked = (state: "open" | "answered" | "dismissed") => ({
  id: "7",
  from: "chex" as const,
  text: "Warm or cool?",
  ask: { id: "7", question: "Warm or cool?", options: ["Warm", "Cool"], multiple: false, state },
});

const id = ChannelId.parse("ch_lamp");
const other = ChannelId.parse("ch_trip");
const session = SessionId.parse("hs_lamp");
const message = { id, session, text: "ship it", media: [] };
const failed = { why: "No connection", again: true };

test("a relaunched send waits for the right live chat before retrying its original payload once", async () => {
  const photo = { uri: "file:///shot.jpg", kind: "photo" as const, type: "image/jpeg" };
  const replyTo = quoteOf(asked("open"));
  assert.ok(replyTo);
  const sent = { ...message, key: newKey(), run: 4, replyTo, media: [photo] };
  const saved = { [id]: [sent] };
  const attempts: Sent[] = [];
  const post = Promise.withResolvers<Sent["failed"]>();

  const outbox = createOutbox(async (item) => {
    attempts.push(item);

    return await post.promise;
  }, saved);

  const live = { ...chat([]), session, run: 4 };
  const [unconfirmed] = outbox.read(id);
  assert.ok(unconfirmed?.failed);
  assert.equal(outbox.sending(), false);
  outbox.reconcile(id, live, false);
  outbox.reconcile(id, { ...live, session: SessionId.parse("hs_other") });
  outbox.reconcile(id, { ...live, run: 3 });
  outbox.reconcile(id, { ...live, sends: false });
  assert.equal(outbox.read(id)[0], unconfirmed);
  await outbox.retry(id, unconfirmed);
  outbox.reconcile(id, live);
  const [retry] = outbox.read(id);
  assert.ok(retry?.failed?.again === true);
  assert.equal(attempts.length, 0);
  outbox.reconcile(id, { ...live, sends: false });
  await outbox.retry(id, retry);
  assert.equal(outbox.read(id)[0]?.failed?.again, undefined);
  assert.equal(attempts.length, 0);
  outbox.reconcile(id, live);
  const [reopened] = outbox.read(id);
  assert.ok(reopened?.failed?.again === true);
  const writing = outbox.retry(id, reopened);
  assert.equal(outbox.sending(), true);
  outbox.discard(id, sent.key);
  await outbox.retry(id, reopened);
  assert.equal(outbox.read(id).length, 1);
  assert.deepEqual(attempts, [sent]);
  post.resolve(undefined);
  await writing;
  assert.equal(outbox.sending(), false);
  assert.deepEqual(outbox.read(id), []);
});

test("a local stop survives relaunch and a late receipt still removes only its own note", async () => {
  let saved: SavedOutbox = {};

  const save = (items: SavedOutbox) => {
    saved = items;

    return true;
  };

  const outbox = createOutbox(async () => failed, {}, save);
  await outbox.send(id, message);
  await outbox.send(id, message);
  outbox.cancel(id);

  const reopened = createOutbox(
    async () => assert.fail("stopped work must stay stopped"),
    saved,
    save,
  );

  reopened.reconcile(id, chat([]));
  const [one, two] = reopened.read(id);
  assert.ok(one && two);
  assert.equal(one.failed?.again, false);
  await reopened.retry(id, one);
  reopened.reconcile(id, chat([], [{ key: `app:${one.key}`, text: message.text, at: "" }]));
  assert.deepEqual(saved, { [id]: [two] });
  reopened.discard(id, two.key);
  assert.deepEqual(saved, {});
});

for (const result of [undefined, failed]) {
  const action = result ? "can be removed locally after failure" : "stays settled after success";

  test(`a relaunched answer ${action}`, async () => {
    let saved: SavedOutbox = {};

    const save = (items: SavedOutbox, clearScope?: string) => {
      assert.equal(clearScope, undefined);
      saved = items;

      return true;
    };

    const outbox = createOutbox(async () => result, {}, save);
    const answer = { ...message, settles: { ask: "7", answer: { text: "Warm" }, version: 1 } };
    await outbox.send(id, answer);
    assert.equal(outbox.sending(), false);

    const restored = createOutbox(
      async () => assert.fail("must not settle an ask twice"),
      saved,
      save,
    );

    const open = chat([asked("open")]);
    restored.reconcile(id, open);
    const [item] = restored.read(id);
    assert.ok(item);
    assert.equal(restored.sending(), false);
    assert.equal(restored.send(id, answer), undefined);
    restored.discard(id, item.key);

    if (result) {
      const [card] = threadOf(open, restored.read(id));
      assert.ok(card?.kind === "ask" && card.ask.state === "open" && !card.sent);
    } else {
      assert.equal(restored.read(id)[0]?.accepted, true);
      restored.reconcile(id, chat([asked("answered")]));
    }

    assert.deepEqual(saved, {});
  });
}

test("a write stays with its conversation through unmount and retires even when nobody is watching", async () => {
  const post = Promise.withResolvers<Sent["failed"]>();
  const outbox = createOutbox(async () => await post.promise);

  const seen: number[] = [];

  const leave = outbox.subscribe(() => {
    seen.push(outbox.read(id).length);
  });

  const writing = outbox.send(id, message);
  leave();
  assert.equal(outbox.read(id).length, 1);
  assert.deepEqual(outbox.read(other), []);
  assert.deepEqual(outbox.read(null), []);

  post.resolve(undefined);
  await writing;
  assert.deepEqual(seen, [1]);
  assert.deepEqual(outbox.read(id), []);
  outbox.reconcile(id, chat([{ from: "chex", text: "latest" }], [], 201));
  assert.deepEqual(outbox.read(id), []);
});

test("only a matching receipt can clear an in-flight reply, even when text repeats", async () => {
  const post = Promise.withResolvers<typeof failed>();
  const outbox = createOutbox(async () => await post.promise);
  const replyTo = { from: "chex" as const, id: "1", text: "Ready?" };
  const writing = outbox.send(id, { ...message, replyTo });
  const [sent] = outbox.read(id);
  assert.ok(sent);

  const echo = { from: "me" as const, text: message.text, replyTo };
  const waiting = { key: `app:${sent.key}`, text: message.text, at: "" };
  outbox.reconcile(id, chat([{ ...echo, replyTo: { ...replyTo, id: "2" } }, echo]));
  outbox.reconcile(id, chat([], [{ ...waiting, key: `telegram:${sent.key}` }]));
  outbox.reconcile(other, chat([], [waiting]));
  assert.deepEqual(outbox.read(id), [sent]);

  outbox.reconcile(id, chat([], [waiting]));
  assert.deepEqual(outbox.read(id), []);
  post.resolve(failed);
  await writing;
  outbox.reconcile(id, chat([{ from: "chex", text: "latest" }], [], 201));
  assert.deepEqual(outbox.read(id), []);
});

test("after a lost acknowledgement, a confirmed turn clears only its own retry even if we missed waiting", async () => {
  const outbox = createOutbox(async () => failed);
  await outbox.send(id, message);
  await outbox.send(id, message);
  const [first, second] = outbox.read(id);
  assert.ok(first?.failed && second?.failed);

  const turn = { from: "me" as const, text: message.text, key: `app:${second.key}` };
  const confirmed = Chat.parse(chat([turn]));
  outbox.reconcile(id, confirmed);
  assert.deepEqual(outbox.read(id), [first]);
});

test("a different session cannot retry an old send", async () => {
  const outbox = createOutbox(async () => failed);
  const work = WorkId.parse("tk_lamp");
  const before = `${work}:hs_first`;
  const after = `${work}:hs_fresh`;
  await outbox.send(before, { ...message, id: work });
  const [sent] = outbox.read(before);
  assert.ok(sent);
  await outbox.retry(after, sent);
  assert.deepEqual(outbox.read(after), []);
  assert.equal(outbox.read(before)[0], sent);
});

test("out-of-order completions settle only their own send", async () => {
  const post = Promise.withResolvers<Sent["failed"]>();

  const outbox = createOutbox(async (sent) =>
    sent.text === message.text ? await post.promise : undefined,
  );

  const first = outbox.send(id, message);
  const [pending] = outbox.read(id);
  await outbox.send(id, { ...message, text: "and the docs" });
  assert.deepEqual(outbox.read(id), [pending]);
  post.resolve(failed);
  await first;
  assert.deepEqual(outbox.read(id), [{ ...pending, failed }]);
});

test("a retry preserves the same key and payload, even after leaving a thread, and runs once", async () => {
  const attempts: Sent[] = [];

  const outbox = createOutbox(async (sent) => {
    attempts.push(sent);

    return attempts.length === 1 ? failed : undefined;
  });

  const photo = { uri: "file:///shot.jpg", kind: "photo" as const, type: "image/jpeg" };
  await outbox.send(id, { id, session, text: "", media: [photo] });
  const [sent] = outbox.read(id);
  assert.ok(sent?.failed);
  await Promise.all([outbox.retry(id, sent), outbox.retry(id, sent)]);
  await outbox.retry(id, sent);
  assert.equal(attempts.length, 2);
  assert.deepEqual(attempts[0], attempts[1]);
  assert.deepEqual(outbox.read(id), []);
});

test("a message chex never got goes again once by itself, in order, then waits for a tap", async () => {
  const lost = { why: "Delivery unconfirmed" };
  const attempts: string[] = [];

  const outbox = createOutbox(async (sent) => {
    attempts.push(sent.text);

    return lost;
  });

  await outbox.send(id, { ...message, text: "one" });
  await outbox.send(id, { ...message, text: "two" });

  outbox.reconcile(id, chat([]), true, null);
  assert.deepEqual(attempts, ["one", "two"]);

  const [first] = outbox.read(id);
  outbox.reconcile(id, chat([]), true, new Set([`app:${first?.key}`]));
  await settle();
  assert.deepEqual(attempts, ["one", "two", "two"]);

  outbox.reconcile(id, chat([]), true, new Set());
  await settle();
  assert.deepEqual(attempts, ["one", "two", "two"]);
  assert.deepEqual(
    outbox.read(id).map(({ text, failed: state }) => [text, state?.again]),
    [["two", true]],
  );
});

test("a fresh start, an answer or a message from before relaunch never goes again by itself", async () => {
  const lost = { why: "Delivery unconfirmed" };
  let attempts = 0;

  const post = async () => {
    attempts += 1;

    return lost;
  };

  const settles = { ask: "7", answer: { text: "Warm" }, version: 5 };
  const saved = { [id]: [{ ...message, key: newKey() }] };

  for (const [outbox, sent] of [
    [createOutbox(post), { ...message, fresh: true }],
    [createOutbox(post), { ...message, settles }],
    [createOutbox(post, saved), undefined],
  ] as const) {
    if (sent) {
      // oxlint-disable-next-line no-await-in-loop -- one case at a time
      await outbox.send(id, sent);
    }

    const before = attempts;
    outbox.reconcile(id, chat([asked("open")]), true, new Set());
    // oxlint-disable-next-line no-await-in-loop -- one case at a time
    await settle();
    assert.equal(attempts, before);
  }
});

for (const choices of [["Warm"], null]) {
  const outcome = choices ? "answered" : "dismissed";

  test(`an ask takes one action and retires when ${outcome}`, async () => {
    const outbox = createOutbox(async () => failed);

    await outbox.send(id, {
      id,
      session,
      text: choices?.join(", ") ?? "",
      media: [],
      settles: { ask: "7", answer: choices ? { choices } : null },
    });
    await outbox.send(id, { ...message, settles: { ask: "7", answer: { choices: ["Cool"] } } });
    const [sent] = outbox.read(id);
    assert.ok(sent);
    assert.deepEqual(sent.settles?.answer, choices ? { choices } : null);
    outbox.reconcile(id, chat([{ from: "chex", text: "latest" }], [], 201));
    assert.deepEqual(outbox.read(id), [sent]);
    outbox.reconcile(id, chat([asked("open"), { from: "me", text: sent.text }]));
    assert.deepEqual(outbox.read(id), [sent]);
    outbox.reconcile(id, chat([asked(outcome)]));
    assert.deepEqual(outbox.read(id), []);
  });
}

test("an older answered question leaves the outbox when it disappears from a newer snapshot", async () => {
  const post = Promise.withResolvers<Sent["failed"]>();
  const outbox = createOutbox(async () => await post.promise);
  const settles = { ask: "7", answer: { text: "Warm" }, version: 5 };
  post.resolve(undefined);
  await outbox.send(id, { ...message, run: 1, settles });
  const latest = { ...chat([{ from: "chex", text: "latest" }], [], 201), run: 1 };
  outbox.reconcile(id, latest);
  assert.equal(outbox.read(id).length, 1);
  outbox.reconcile(id, { ...latest, version: 6, turns: [asked("open")] });
  assert.equal(outbox.read(id).length, 1);
  outbox.reconcile(id, { ...latest, version: 7 });
  assert.deepEqual(outbox.read(id), []);
});

test("retrying a thread answer in Chat leaves one answered card in both views even if the retry times out", async () => {
  const timeout = Promise.withResolvers<typeof failed>();
  let attempts = 0;

  const outbox = createOutbox(async () => {
    attempts += 1;

    return attempts === 1 ? failed : await timeout.promise;
  });

  const question = asked("open");
  const open = chat([question]);
  const [thread] = threadOf(open, []);
  assert.ok(thread?.kind === "ask");
  await outbox.send(id, {
    id,
    session,
    text: "Warm",
    media: [],
    settles: { ask: thread.ask.id, answer: { choices: ["Warm"] } },
  });

  const [card] = linesOf(open, [], outbox.read(id));
  assert.ok(card?.kind === "ask" && card.sent?.failed?.again === true);
  const retry = outbox.retry(id, card.sent);
  const [sending] = threadOf(open, outbox.read(id));
  assert.ok(sending?.kind === "ask" && sending.sent);
  assert.equal(sending.sent.failed, undefined);
  assert.equal(sending.sent.text, "Warm");

  const answered = asked("answered");

  const confirmed = chat([
    { ...answered, ask: { ...answered.ask, choices: ["Warm"] } },
    { from: "me", text: "Warm", answerTo: question.ask.id, replyTo: quoteOf(question) },
  ]);

  outbox.reconcile(id, confirmed);
  timeout.resolve(failed);
  await retry;
  assert.equal(attempts, 2);
  const pending = outbox.read(id);

  for (const view of [linesOf(confirmed, [], pending), threadOf(confirmed, pending)]) {
    assert.equal(view.length, 1);
    const [answer] = view;
    assert.ok(answer?.kind === "ask");
    assert.equal(answer.sent, undefined);
    assert.equal(answer.ask.state, "answered");
    assert.deepEqual(answer.ask.choices, ["Warm"]);
  }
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

test("a quote of a file-only response identifies the files", () => {
  const file = { id: "up_1", name: "report.pdf", mimeType: "application/pdf", size: 100 };
  const turn = { id: "hs_1:55", from: "chex" as const, text: "", files: [file] };
  assert.equal(quoteOf(turn)?.text, "report.pdf");
  assert.equal(quoteOf({ ...turn, text: "Read this" })?.text, "Read this");
});

test("quotes keep the selected photo and give captionless media a visible label", () => {
  const first = Shared.parse({ id: "md_first", kind: "photo" });
  const second = Shared.parse({ id: "md_second", kind: "photo" });
  const video = Shared.parse({ id: "md_video", kind: "video" });
  const source = { id: "in_first", from: "me" as const, text: "", media: [first] };
  const quote = { ...source, text: "Photo" };

  assert.deepEqual(quoteOf(source), quote);
  assert.deepEqual(quoteOf({ ...source, id: "in_second", media: [second] }), {
    ...quote,
    id: "in_second",
    media: [second],
  });
  assert.equal(quoteOf({ ...source, media: [video] })?.text, "Video");
  assert.equal(quoteOf({ ...source, media: [first, video] })?.text, "Photo, Video");
  assert.equal(quoteOf({ ...source, text: "Map of the bay" })?.text, "Map of the bay");

  const saved = Chat.parse(chat([{ from: "me", text: "Use this one", replyTo: quote }]));
  assert.deepEqual(saved.turns[0]?.replyTo, quote);
});

test("app keys fit what chex takes", () => {
  assert.match(newKey(), /^app-[\w-]{8,60}$/u);
});

test("agent handoffs keep their sender and original words in Chat, threads and reply quotes", () => {
  const turn = {
    id: "in_1",
    from: "chex" as const,
    text: "(plan) check the account",
    via: { kind: "channel" as const, id: "ch_general", name: "General", forwarded: false },
  };

  const [line] = linesOf(chat([turn]), [], []);
  assert.ok(line?.kind === "said");
  assert.equal(line.turn.via?.name, "General");
  assert.deepEqual(said(turn), { kind: "routed", text: turn.text, label: "From General" });
  assert.equal(quoteOf(turn)?.from, "chex");
  const forwarded = { ...turn, via: { ...turn.via, forwarded: true } };
  assert.deepEqual(said(forwarded), {
    kind: "routed",
    text: turn.text,
    label: "Forwarded from General",
  });
  assert.deepEqual(said({ ...forwarded, from: "me" }), said(forwarded));
  assert.equal(quoteOf(forwarded)?.from, "chex");
  assert.equal(quoteOf({ ...forwarded, from: "me" })?.from, "me");
});

test("what you did in a thread reads as an event, and a voice message as your words", () => {
  const text = "(FYI)\nFirst line\nSecond line\nThird line\nLast line";
  assert.deepEqual(said({ from: "me", key: "app:one", text }), { kind: "me", text });
  const media = [Shared.parse({ id: "md_1", kind: "photo" })];
  assert.deepEqual(said({ from: "me", text, media }), { kind: "me", text });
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

test("an accepted answer stays settled through a delayed poll and cannot be sent twice", async () => {
  let writes = 0;

  const outbox = createOutbox(async () => {
    writes += 1;

    return writes > 1 ? failed : undefined;
  });

  const answer = { ...message, settles: { ask: "7", answer: { choices: ["Warm"] } } };
  await outbox.send(id, answer);
  outbox.reconcile(id, chat([asked("open")]));
  await outbox.send(id, answer);
  assert.equal(writes, 1);
  assert.equal(outbox.read(id).length, 1);
  outbox.reconcile(id, chat([asked("answered")]));
  assert.deepEqual(outbox.read(id), []);
});

test("only an unquoted text command starts fresh", () => {
  assert.equal(freshRequest("/new", []), "");
  assert.equal(freshRequest("/new  pick the second", []), "pick the second");
  assert.equal(freshRequest("/newsletter", []), undefined);
  assert.equal(freshRequest("/new", [], quoteOf(asked("open"))), undefined);
  assert.equal(
    freshRequest("/new", [{ uri: "file:///a.jpg", type: "image/jpeg", kind: "photo" }]),
    undefined,
  );
});

test("retrying an old /new cannot interrupt a newer message or erase a typed answer", async () => {
  const calls: Sent[] = [];
  const upload = Promise.withResolvers<Sent["failed"]>();
  let saved: SavedOutbox = {};

  const outbox = createOutbox(
    async (sent, signal) => {
      calls.push(sent);

      if (sent.fresh === true || sent.settles) {
        return failed;
      }

      await upload.promise;
      assert.equal(signal.aborted, false);
    },
    {},
    (items) => {
      saved = items;

      return true;
    },
  );

  await outbox.send(id, { ...message, fresh: true, freshVersion: 1 });
  const [reset] = outbox.read(id);
  assert.ok(reset?.failed?.again === true);
  assert.equal(pendingText(reset), "/new ship it");
  const writing = outbox.send(id, { ...message, text: "Wait" });
  assert.equal(outbox.read(id)[0]?.failed?.again, false);
  await outbox.send(id, {
    ...message,
    text: "Warm",
    settles: { ask: "7", answer: { text: "Warm" } },
  });
  await outbox.retry(id, reset);
  upload.resolve(undefined);
  await writing;
  assert.deepEqual(calls.map(pendingText), ["/new ship it", "Wait", "Warm"]);

  const restored = createOutbox(async () => assert.fail("stale reset"), saved);
  restored.reconcile(id, chat([asked("open")]));
  const [stale, answer] = restored.read(id);
  assert.ok(stale && answer);
  assert.equal(stale.failed?.again, false);
  await restored.retry(id, stale);
  assert.deepEqual(answer.settles?.answer, { text: "Warm" });
  assert.equal(answer.failed?.again, true);
});

test("a newer snapshot retires an unconfirmed /new even without a new run", async () => {
  const reset = { ...message, key: newKey(), run: 1, fresh: true, freshVersion: 2 };

  const outbox = createOutbox(async () => assert.fail("newer work must survive"), {
    [id]: [reset],
  });

  const unchanged = { ...chat([]), version: 2, run: 1 };
  outbox.reconcile(id, unchanged);
  const [retry] = outbox.read(id);
  assert.ok(retry?.failed?.again === true);
  outbox.reconcile(id, unchanged, false);
  await outbox.retry(id, retry);
  assert.equal(outbox.read(id)[0]?.failed?.again, undefined);
  outbox.reconcile(id, { ...chat([{ from: "me", text: "New work" }]), version: 3, run: 1 });
  const [stale] = outbox.read(id);
  assert.ok(stale && stale.failed?.again === false);
  await outbox.retry(id, stale);
});

test("closing an ask elsewhere preserves a typed answer until its own receipt arrives", () => {
  const sent = { ...message, key: newKey(), settles: { ask: "7", answer: { text: message.text } } };
  const outbox = createOutbox(async () => assert.fail("closed question"), { [id]: [sent] });
  const dismissed = chat([asked("dismissed")]);
  outbox.reconcile(id, dismissed);
  const [note] = outbox.read(id);
  assert.ok(note && note.failed?.again === false);
  assert.equal(note.text, message.text);
  assert.equal(note.settles, undefined);
  assert.equal(linesOf(dismissed, [], [note]).at(-1)?.kind, "sending");
  outbox.reconcile(id, chat([{ from: "me", text: message.text, key: `app:answer:${sent.key}` }]));
  assert.deepEqual(outbox.read(id), []);
});

test("a lost response to /new cannot put stopped work back in the outbox", async () => {
  const outbox = createOutbox(async () => failed);
  await outbox.send(id, { ...message, fresh: true });
  const [sent] = outbox.read(id);
  assert.ok(sent?.failed);
  const turn = { from: "me", text: sent.text, key: `app:new:${sent.key}` };

  const stopped = Chat.parse({
    ...chat([]),
    turns: [
      { ...turn, cancelled: true },
      { ...turn, uncertain: true },
    ],
  });

  assert.deepEqual(stopped.turns.map(deliveryNote), [
    "Cancelled before delivery",
    "Delivery uncertain",
  ]);
  outbox.reconcile(id, stopped);
  assert.deepEqual(outbox.read(id), []);
});

test("starting fresh retires retries, blocks new sends until acknowledged and leaves other chats alone", async () => {
  const restart = Promise.withResolvers<Sent["failed"]>();
  const writes: string[] = [];

  const outbox = createOutbox(async (sent) => {
    writes.push(sent.text);

    return sent.fresh === true ? await restart.promise : failed;
  });

  await outbox.send(id, message);
  const [old] = outbox.read(id);
  assert.ok(old?.failed?.again === true);
  const starting = outbox.send(id, { ...message, text: "first", fresh: true });
  assert.equal(startingFresh(outbox.read(id)), true);
  assert.equal(outbox.read(id)[0]?.failed?.again, false);
  await outbox.retry(id, old);
  await outbox.send(id, { ...message, text: "too soon" });
  await outbox.send(other, { ...message, id: other, text: "unrelated" });
  restart.resolve(undefined);
  await starting;
  assert.equal(startingFresh(outbox.read(id)), false);
  await outbox.send(id, { ...message, text: "second" });

  assert.deepEqual(writes, [message.text, "first", "unrelated", "second"]);
});
