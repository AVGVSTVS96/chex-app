import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import * as z from "zod/mini";

import { ChannelDetail, stateOf, whenOf, workOf } from "../src/live/channels";
import { factsOf, picturedAs } from "../src/live/files";
import { Chat, TaskList } from "../src/live/tasks";
import { listed, stampOf, threadOf } from "../src/live/thread";

const read = (file: string) =>
  z.record(z.string(), z.unknown()).parse(JSON.parse(readFileSync(file, "utf-8")));

const channels = read("scripts/duo-channels.json");
const detail = (id: string) => ChannelDetail.parse(channels[`/channels/${id}`]);
const chat = (id: string) => Chat.parse(channels[`/channels/${id}/chat`]);

const shape = (id: string) =>
  threadOf(chat(id)).map((entry) =>
    entry.kind === "said" ? `${entry.turn.from}: ${entry.turn.text.slice(0, 12)}` : "stamp",
  );

test("a thread is its messages in order, stamped at its start and after each gap in time", () => {
  assert.deepEqual(shape("ch_trip"), [
    "stamp",
    "me: Can you find",
    "hex: Found three ",
    "stamp",
    "me: Pine Hollow,",
    "hex: Booked Pine ",
  ]);
});

test("a stamp names its day, then its time", () => {
  const now = new Date(2026, 11, 8, 10, 0);

  assert.match(stampOf(new Date(2026, 11, 8, 8, 51).toISOString(), now), /^Today 8:51/u);
  assert.match(stampOf(new Date(2026, 11, 7, 23, 0).toISOString(), now), /^Yesterday 11:00/u);
  assert.match(stampOf(new Date(2026, 11, 2, 9, 0).toISOString(), now), /^Dec 2 9:00/u);
});

test("a channel's state is its session's, stopped once its turn failed or was cut, and done once archived", () => {
  assert.deepEqual(
    ["ch_lamp", "ch_garden", "ch_trip", "ch_backup", "ch_crash", "ch_changelog"].map((id) =>
      stateOf(detail(id).channel),
    ),
    ["needs", "working", "idle", "failed", "failed", "done"],
  );
});

test("the header says how many workers a working task has, else when, and nothing once done", () => {
  const now = new Date("2026-12-08T09:00:00.000Z");

  assert.equal(whenOf(detail("ch_garden").channel, now), "2 workers");
  assert.equal(whenOf(detail("ch_changelog").channel, now), "");
  assert.notEqual(whenOf(detail("ch_lamp").channel, now), "");
});

test("the work line says what hex and each worker are doing now, only while the task works", () => {
  assert.deepEqual(workOf(detail("ch_garden")), {
    doing: ["Laying out the beds", "Comparing two seed shops", "Reading the yard survey"],
    workers: 2,
  });
  assert.equal(workOf(detail("ch_trip")), null);
  assert.equal(workOf(detail("ch_lamp")), null);
});

test("a reply's file is named by its kind and size, and pictured as what it is", () => {
  const [packing] = chat("ch_trip").turns.flatMap((turn) => turn.files ?? []);

  assert.ok(packing);
  assert.equal(factsOf(packing), "PDF, 48 KB");
  assert.equal(picturedAs(packing), "page");
  assert.equal(picturedAs({ ...packing, mimeType: "image/png" }), "image");
  assert.equal(picturedAs({ ...packing, mimeType: "application/zip" }), "glyph");
});

test("Tasks leaves out a session that said nothing and ran no agent", () => {
  const { tasks } = TaskList.parse(read("scripts/duo-sessions.json")["/tasks"]);

  assert.deepEqual(
    listed(tasks).map((row) => row.id),
    ["hs_lamp", "hs_garden", "hs_general", "hs_trip", "hs_call"],
  );
});
