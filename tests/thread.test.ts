import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import * as z from "zod/mini";

import { ChannelDetail, ChannelId, signOf, whenOf } from "../src/live/channels";
import { factsOf, picturedAs } from "../src/live/files";
import { linesOf } from "../src/live/general";
import { prepend } from "../src/live/history";
import { activeWork } from "../src/live/task-list";
import { Chat, SessionId } from "../src/live/tasks";
import type { AskTurn, ChatTurn } from "../src/live/tasks";
import { askAction, openQuestion, stampOf, threadOf } from "../src/live/thread";

const read = (file: string) =>
  z.record(z.string(), z.unknown()).parse(JSON.parse(readFileSync(file, "utf-8")));

const channels = read("scripts/duo-channels.json");
const detail = (id: string) => ChannelDetail.parse(channels[`/channels/${id}`]);
const chat = (id: string) => Chat.parse(channels[`/channels/${id}/chat`]);

const shape = (id: string) =>
  threadOf(chat(id), []).map((entry) =>
    entry.kind === "said" ? `${entry.turn.from}: ${entry.turn.text.slice(0, 12)}` : "stamp",
  );

const asking = (id: string, question: string, more: Partial<AskTurn> = {}): ChatTurn => ({
  id,
  from: "chex",
  text: question,
  ask: { id, question, options: ["Yes", "No"], multiple: false, state: "open", ...more },
});

const talk = (turns: ChatTurn[]): Chat => ({
  version: 1,
  sends: true,
  total: turns.length,
  turns,
  waiting: [],
});

const quote = (turn: ChatTurn) => ({ id: turn.id, from: turn.from, text: turn.text });

const lamp = ChannelId.parse("ch_lamp");

test("a thread is its messages in order, stamped at its start and after each gap in time", () => {
  assert.deepEqual(shape("ch_trip"), [
    "stamp",
    "me: Can you find",
    "chex: Found three ",
    "stamp",
    "me: Pine Hollow,",
    "chex: Booked Pine ",
  ]);
});

test("older messages fill the gap after open questions, keeping the same cards and bubbles", () => {
  const question = { ...asking("1", "Which door?"), at: "2026-12-08T09:05:00Z" };
  const last = { id: "in_2", from: "me" as const, text: "Wait", at: "2026-12-08T09:09:00Z" };
  const latest = { ...talk([question, last]), before: "in_2", total: 4 };

  const earlier = talk([
    { id: "in_1", from: "me", text: "A delivery", at: "2026-12-08T09:00:00Z" },
    question,
    { id: "3", from: "chex", text: "They're here.", at: "2026-12-08T09:08:00Z" },
  ]);

  const merged = prepend(latest, earlier);
  assert.ok(merged);

  for (const [short, full] of [
    [threadOf(latest, []), threadOf(merged, [])],
    [linesOf(latest, [], []), linesOf(merged, [], [])],
  ] as const) {
    assert.deepEqual(
      short.map((entry) => entry.kind),
      ["stamp", "ask", "earlier", "stamp", "said"],
    );
    assert.deepEqual(
      full.map((entry) => entry.kind),
      ["stamp", "said", "ask", "said", "said"],
    );
    assert.deepEqual(full[2], short[1]);
    assert.deepEqual(full.at(-1), short.at(-1));
  }
});

test("an ask link expires at its deadline while the other answers remain available", () => {
  const now = new Date(2026, 11, 12, 10);
  const expires = new Date(2026, 11, 12, 11);
  const url = "https://accounts.example/sign-in?token=opaque";
  const question = asking("7", "Connect?", { url, expiresAt: expires.toISOString() });
  const decoded = Chat.parse({ ...talk([question]), session: "hs_lamp" });
  assert.equal(decoded.session, "hs_lamp");
  const [entry] = threadOf(decoded, []);
  assert.ok(entry?.kind === "ask");
  const { ask } = entry;
  assert.deepEqual(ChannelDetail.parse({ ...detail("ch_lamp"), ask }).ask?.url, url);
  assert.deepEqual(askAction(ask, now).link, { url, label: "accounts.example" });
  assert.match(askAction(ask, now).note ?? "", /^Expires Today 11:00/u);
  assert.deepEqual(askAction(ask, expires), { note: "Link expired" });
  assert.equal(ask.state, "open");
  assert.deepEqual(ask.options, ["Yes", "No"]);
  assert.equal(askAction({ ...ask, url: "chex://task/tk_trip" }, now).link?.label, "View task");
  assert.equal(askAction({ ...ask, url: "file:///local" }, now).link, undefined);
});

test("each question is a card where it was asked, numbered among the open ones", () => {
  const entries = threadOf(
    talk([
      asking("1", "Ship it?"),
      asking("2", "Which door?", { state: "answered", choices: ["Yes"] }),
      { id: "in_1", from: "me", text: "hold on" },
      asking("4", "Order it?"),
    ]),
    [],
  );

  assert.deepEqual(
    entries.map((entry) => (entry.kind === "ask" ? (entry.count ?? entry.ask.state) : entry.kind)),
    [{ index: 1, total: 2 }, "answered", "said", { index: 2, total: 2 }],
  );
});

test("Tasks opens the first unanswered card even before the page boundary. A notice opens its own card", () => {
  const turns = [
    asking("hs_lamp:1", "Which door?"),
    asking("hs_lamp:9", "Order it?", { state: "dismissed" }),
    asking("hs_lamp:10", "Which colour?", { state: "answered", choices: ["Warm"] }),
    asking("hs_lamp:11", "Use a dimmer?"),
    { id: "in_12", from: "me" as const, text: "Check prices too." },
  ];

  const entries = threadOf({ ...talk(turns), total: 16, before: "hs_lamp:9" }, []);

  assert.equal(openQuestion(entries), "hs_lamp:1");
  assert.equal(openQuestion(entries, "hs_lamp:11"), "hs_lamp:11");
  assert.equal(openQuestion(entries, "hs_lamp:10"), "hs_lamp:1");
  assert.equal(openQuestion(entries, "missing"), "hs_lamp:1");
  assert.equal(openQuestion(threadOf(talk(turns.slice(1, 3)), [])), undefined);
});

test("an answer by options is the card's alone, and a typed one stays a reply", () => {
  const picked = asking("1", "Which door?", { state: "answered", choices: ["Yes", "No"] });
  const typed = asking("3", "Order it?", { state: "answered", text: "next week" });

  const entries = threadOf(
    talk([
      picked,
      { id: "in_1", from: "me", text: "Yes, No", answerTo: "1", replyTo: quote(picked) },
      typed,
      { id: "in_2", from: "me", text: "next week", answerTo: "3", replyTo: quote(typed) },
      { id: "in_3", from: "me", text: "Yes, No", replyTo: quote(picked) },
    ]),
    [],
  );

  assert.deepEqual(
    entries.map((entry) => (entry.kind === "said" ? entry.turn.id : entry.kind)),
    ["ask", "ask", "in_2", "in_3"],
  );
});

test("what's on its way to a question rides on its card", () => {
  const answer = {
    id: lamp,
    session: SessionId.parse("hs_lamp"),
    key: "app-1",
    text: "Yes",
    media: [],
    total: 1,
    settles: { ask: "1", answer: { choices: ["Yes"] } },
  };

  const entries = threadOf(talk([asking("1", "Ship it?"), asking("2", "Order it?")]), [answer]);
  const [first, second] = entries;
  const failed = { ...answer, failed: { why: "Delivery unconfirmed" } };

  assert.equal(openQuestion(entries, "1"), "2");
  assert.equal(openQuestion(threadOf(talk([asking("1", "Ship it?")]), [failed])), "1");
  assert.deepEqual([first?.kind, second?.kind], ["ask", "ask"]);
  assert.equal(first?.kind === "ask" && first.sent, answer);
  assert.equal(second?.kind === "ask" && second.sent, undefined);
});

test("the stand-in lamp thread shows its three questions and hides the picked answer's echo", () => {
  const entries = threadOf(chat("ch_lamp"), []);

  assert.deepEqual(
    entries.flatMap((entry) => (entry.kind === "ask" ? entry.ask.state : [])),
    ["answered", "dismissed", "open"],
  );
  assert.ok(!entries.some((entry) => entry.kind === "said" && entry.turn.id === "in_2"));
  assert.ok(entries.some((entry) => entry.kind === "said" && entry.turn.id === "in_3"));
});

test("a stamp names its day, then its time", () => {
  const now = new Date(2026, 11, 8, 10, 0);

  assert.match(stampOf(new Date(2026, 11, 8, 8, 51).toISOString(), now), /^Today 8:51/u);
  assert.match(stampOf(new Date(2026, 11, 7, 23, 0).toISOString(), now), /^Yesterday 11:00/u);
  assert.match(stampOf(new Date(2026, 11, 2, 9, 0).toISOString(), now), /^Dec 2 9:00/u);
});

test("a channel's sign is its session's state, stopped once its turn failed, and done once archived", () => {
  assert.deepEqual(
    ["ch_lamp", "ch_garden", "ch_trip", "ch_backup", "ch_crash", "ch_changelog"].map((id) =>
      signOf(detail(id).channel),
    ),
    ["needs", "working", "idle", "failed", "idle", "done"],
  );
});

test("the header says how many workers a working task has, else when, and nothing once done", () => {
  const now = new Date("2026-12-08T09:00:00.000Z");

  assert.equal(whenOf(detail("ch_garden").channel, now), "2 workers");
  assert.equal(whenOf(detail("ch_changelog").channel, now), "");
  assert.notEqual(whenOf(detail("ch_lamp").channel, now), "");
});

test("the work line says what chex and each worker are doing now, only while the task works", () => {
  assert.deepEqual(
    activeWork(
      detail("ch_garden").channel,
      detail("ch_garden").workers.map((worker) => worker.line ?? worker.label),
    ),
    {
      doing: ["Laying out the beds", "Comparing two seed shops", "Reading the yard survey"],
      workers: 2,
    },
  );
  assert.equal(activeWork(detail("ch_trip").channel, []), null);
  assert.equal(activeWork(detail("ch_lamp").channel, []), null);
});

test("a reply's file is named by its kind and size, and pictured as what it is", () => {
  const [packing] = chat("ch_trip").turns.flatMap((turn) => turn.files ?? []);

  assert.ok(packing);
  assert.equal(factsOf(packing), "PDF, 48 KB");
  assert.equal(picturedAs(packing), "page");
  assert.equal(picturedAs({ ...packing, mimeType: "image/png" }), "image");
  assert.equal(picturedAs({ ...packing, mimeType: "application/zip" }), "glyph");
});
