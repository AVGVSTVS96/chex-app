import assert from "node:assert/strict";
import test from "node:test";

import { ChannelId } from "../src/live/channels";
import { deliveryNote, freshRequest, newKey, quoteOf, said } from "../src/live/chat";
import type { Sent } from "../src/live/chat";
import { linesOf } from "../src/live/general";
import { Shared } from "../src/live/media";
import { createOutbox, startingFresh } from "../src/live/outbox";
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
