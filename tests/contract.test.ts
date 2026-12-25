import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import * as z from "zod";

import { Models } from "../src/live/agent";
import {
  CallList,
  CallRecord,
  ENDINGS,
  SOURCES,
  callDetails,
  callName,
  timeline,
} from "../src/live/calls";
import { ChannelDetail, ChannelList } from "../src/live/channels";
import { quoteOf, said } from "../src/live/chat";
import { timelineOf } from "../src/live/drawer";
import { pointersIn } from "../src/live/general";
import { prepend } from "../src/live/history";
import { selectionOf } from "../src/live/sidebar";
import { tasksOf } from "../src/live/task-list";
import { Chat, TaskStep } from "../src/live/tasks";
import { openQuestion, threadOf } from "../src/live/thread";
import { WorkDetail, WorkList } from "../src/live/work";
import { nth } from "./nth";

const Answer = z.record(z.string(), z.json());

const real = (name: string) =>
  Answer.parse(
    JSON.parse(readFileSync(new URL(`fixtures/${name}.json`, import.meta.url), "utf-8")),
  );

test("the app still reads the recorded Chex responses", () => {
  for (const [name, schema] of [
    ["calls", CallList],
    ["call", CallRecord],
    ["chat", Chat],
  ] as const) {
    const answer = schema.safeParse(real(name));
    assert.ok(answer.success, `${name}: ${answer.error?.message}`);
  }
});

test("turns without IDs still read, and expired questions stay closed", () => {
  const { turns } = Chat.parse({
    ...real("chat"),
    turns: [
      { from: "me", text: "Ship it" },
      {
        id: "7",
        from: "chex",
        text: "Sure?",
        ask: { id: "7", question: "Sure?", options: ["Yes"], multiple: false, state: "expired" },
      },
    ],
  });

  assert.equal(nth(turns, 0).id, undefined);
  assert.equal(nth(turns, 1).ask?.state, "expired");
  assert.equal(quoteOf(nth(turns, 1)), undefined);
});

test("an answer from before chex was renamed, which calls it hex, reads as chex's", () => {
  const { turns } = Chat.parse({ ...real("chat"), turns: [{ from: "hex", text: "Shipped." }] });
  assert.equal(nth(turns, 0).from, "chex");
  assert.equal(CallRecord.parse({ ...real("call"), end: "hex" }).end, "chex");
});

const schemaOf = (route: string) => {
  if (route === "/models") {
    return Models;
  }

  if (route.startsWith("/channels?") || route === "/channels") {
    return ChannelList;
  }

  return route.endsWith("/chat") ? Chat : ChannelDetail;
};

test("every channel the checks' stand-in answers reads in this app, with each state chex sends", () => {
  const stand = Answer.parse(
    JSON.parse(readFileSync(new URL("../scripts/duo-channels.json", import.meta.url), "utf-8")),
  );

  for (const [route, answer] of Object.entries(stand)) {
    const read = schemaOf(route).safeParse(answer);
    assert.ok(read.success, `${route}: ${read.error?.message}`);
  }

  const { channels } = ChannelList.parse(stand["/channels?include=archived"]);
  const { turns } = Chat.parse(stand["/channels/ch_general/chat"]);

  assert.ok(channels.some(({ live }) => live?.failed === true));
  assert.ok(channels.some(({ live }) => live?.cut === true));
  assert.ok(channels.some(({ archived }) => archived));
  assert.ok(turns.some(({ via }) => via?.forwarded === true));
  assert.ok(turns.some(({ ask }) => ask?.state === "open"));

  const lamp = Chat.parse(stand["/channels/ch_lamp/chat"]).turns;

  for (const state of ["open", "answered", "dismissed"] as const) {
    assert.ok(
      lamp.some(({ id, ask }) => ask?.state === state && ask.id === id),
      state,
    );
  }

  assert.ok(lamp.some(({ ask }) => ask?.state === "open" && ask.pick !== undefined));
  assert.ok(lamp.some(({ from, replyTo }) => from === "me" && replyTo?.id !== undefined));
});

test("every call chex lists shows where it came from and how it ended", () => {
  const { calls } = CallList.parse(real("calls"));

  for (const call of calls) {
    assert.ok(SOURCES[call.from].symbol, call.from);

    if (call.end) {
      assert.ok(ENDINGS[call.end].line, call.end);
    }

    assert.ok(callName(call) && callDetails(call));
  }
});

test("a value chex adds later reads as the nearest one this app knows, and no list fails over it", () => {
  const record = CallRecord.parse({
    ...real("call"),
    from: "zoom",
    end: "timeout",
    moments: [{ at: 1, kind: "joined", text: "Someone joined" }],
  });

  assert.equal(SOURCES[record.from].symbol, "phone");
  assert.equal(record.end, undefined);
  assert.equal(timeline(record).filter((moment) => moment.kind === "mark").length, 0);

  const step = TaskStep.parse({
    at: "2026-11-03T08:00:00.000Z",
    kind: "browse",
    text: "Opened a page",
    state: "odd",
  });

  assert.equal(step.kind, "tool");
  assert.equal(step.state, undefined);
});

test("a Discord call, as chex records one from its Discord voice channel, says so", () => {
  const call = CallRecord.parse({ ...real("call"), from: "discord" });
  assert.equal(SOURCES[call.from].started, "You called from Discord");
});

test("past answer markers stay readable without duplicating transcript turns", () => {
  const record = CallRecord.parse({
    ...real("call"),
    moments: [
      { at: 1, kind: "answered", text: "Yes" },
      { at: 2, kind: "undone", text: "Yes" },
    ],
  });

  assert.deepEqual(
    record.moments?.map((moment) => moment.kind),
    ["answered", "undone"],
  );
  assert.equal(timeline(record).filter((moment) => moment.kind === "mark").length, 0);
});

test("a reply to a project milestone uses its reference, separate from the task it opens", () => {
  const fixture = Answer.parse(
    JSON.parse(readFileSync(new URL("../scripts/duo-projects.json", import.meta.url), "utf-8")),
  );

  const { channels } = ChannelList.parse(fixture["/channels?include=archived"]);
  const { tasks } = WorkList.parse(fixture["/v2/tasks"]);
  const { task } = WorkDetail.parse(fixture["/v2/tasks/tk_seeds"]);
  const mirror = nth(Chat.parse(fixture["/channels/ch_garden/chat"]).turns, 0);
  assert.equal(quoteOf(mirror)?.id, "task:seeds");
  assert.equal(mirror.task?.id, task.id);
  assert.equal(task.channelId, nth(channels, 1).id);
  assert.deepEqual(nth(tasks, 0), task);
  Chat.parse(fixture["/v2/tasks/tk_seeds/chat"]);
});

test("a task in Earlier opens from its own link and has its full history", () => {
  const fixture = Answer.parse(
    JSON.parse(readFileSync(new URL("../scripts/duo-projects.json", import.meta.url), "utf-8")),
  );

  const { channels } = ChannelList.parse(fixture["/channels?include=archived"]);
  const { tasks } = WorkList.parse(fixture["/v2/tasks"]);
  const { turns } = Chat.parse(fixture["/channels/ch_general/chat"]);
  const { named } = selectionOf(channels, null);
  const { earlier, now, suggestions } = tasksOf(tasks, channels);

  assert.equal(quoteOf(nth(turns, 0))?.id, "in_seedlings");
  assert.deepEqual(quoteOf(nth(turns, 1)), {
    id: "2",
    from: "chex",
    text: "The beds were ready in November.",
  });
  assert.equal(nth(turns, 3).task?.id, nth(now, 1).item.id);
  assert.equal(nth(turns, 4).task?.id, nth(now, 0).item.id);
  assert.deepEqual(
    named.map((one) => one.name),
    ["Garden"],
  );
  assert.equal(nth(suggestions, 0).item.id, "tk_frost");
  const sheet = WorkDetail.parse(fixture["/v2/tasks/tk_winter"]);
  const { task } = sheet;
  const past = Chat.parse(fixture["/v2/tasks/tk_winter/chat"]);
  const pointer = nth(pointersIn(nth(turns, 2).text, channels).linked, 0);

  assert.equal(pointer.id, task.id);
  assert.equal(nth(earlier, 0).item.id, task.id);
  assert.equal(past.session, task.sessionId);
  assert.equal(nth(past.turns, 0).text, "All beds covered.");
  const steps = timelineOf(sheet, new Date()).rows.flatMap((row) => row.rows);
  assert.equal(steps.at(-1)?.text, "Read the frost forecast");
  assert.equal(past.sends, false);
});

test("the project notice and Tasks land on different open cards before and after loading history", () => {
  const fixture = Answer.parse(
    JSON.parse(readFileSync(new URL("../scripts/duo-projects.json", import.meta.url), "utf-8")),
  );

  const { task, asks } = WorkDetail.parse(fixture["/v2/tasks/tk_water"]);

  const notice = Chat.parse(fixture["/channels/ch_general/chat"]).turns.find(
    (turn) => turn.task?.id === task.id,
  );

  const recent = Chat.parse(fixture["/v2/tasks/tk_water/chat"]);
  const full = prepend(recent, Chat.parse(fixture["/v2/tasks/tk_water/chat?before=hs_water%3A5"]));

  assert.ok(full);
  assert.equal(full.total, full.turns.length);
  assert.equal(recent.session, task.sessionId);
  assert.equal(task.status, "needs_input");

  for (const chat of [recent, full]) {
    const entries = threadOf(chat, []);
    assert.equal(openQuestion(entries), nth(asks, 0).id);
    assert.equal(openQuestion(entries, notice?.task?.askId), nth(asks, 1).id);
  }
});

test("the handoff example routes General’s request into the destination with its original author", () => {
  const fixture = Answer.parse(
    JSON.parse(readFileSync(new URL("../scripts/duo-handoffs.json", import.meta.url), "utf-8")),
  );

  const general = Chat.parse(fixture["/channels/ch_general/chat"]);
  const destination = Chat.parse(fixture["/channels/ch_crash/chat"]);
  const request = nth(general.turns, 0);
  const link = nth(general.turns, 1);
  const forwarded = nth(destination.turns, 0);
  const handoff = nth(destination.turns, 2);

  assert.equal(
    general.turns.some((turn) => turn.via),
    false,
  );
  assert.match(link.text, /chex:\/\/channel\/ch_crash/u);
  assert.equal(link.replyTo, undefined);
  assert.equal(forwarded.text, request.text);
  assert.equal(forwarded.from, request.from);
  assert.equal(said(forwarded).kind, "routed");
  assert.equal(forwarded.via?.forwarded, true);
  assert.equal(handoff.from, "chex");
  assert.equal(handoff.via?.forwarded, false);
  assert.equal(handoff.via?.id, "ch_general");
});
