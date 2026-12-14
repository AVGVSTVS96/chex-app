import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import * as z from "zod/mini";

import { ChannelList, sidebarChannelsOf, signOf } from "../src/live/channels";
import type { Channel, ChannelLive } from "../src/live/channels";
import { tasksOf } from "../src/live/task-list";
import { WorkList } from "../src/live/work";
import { nth } from "./nth";

const stand = z
  .record(z.string(), z.unknown())
  .parse(
    JSON.parse(readFileSync(new URL("../scripts/duo-channels.json", import.meta.url), "utf-8")),
  );

const { channels } = ChannelList.parse(stand["/channels?include=archived"]);

const { tasks } = WorkList.parse(
  z
    .record(z.string(), z.unknown())
    .parse(
      JSON.parse(readFileSync(new URL("../scripts/duo-sessions.json", import.meta.url), "utf-8")),
    )["/v2/tasks"],
);

const withLive = (live: Partial<ChannelLive>, archived = false): Channel => {
  const row = nth(channels, 1);
  assert.ok(row.live);

  return { ...row, archived, live: { ...row.live, ...live } };
};

test("Tasks uses the task records and keeps active work above completed work", () => {
  const { now, earlier } = tasksOf(tasks, channels);

  assert.deepEqual(
    now.map(({ name, sign }) => [name, sign]),
    [
      ["Porch lamp", "needs"],
      ["Crash on launch", "failed"],
      ["Nightly backup", "failed"],
      ["Garden plan", "working"],
      ["Weekend trip", "idle"],
    ],
  );
  assert.deepEqual(
    earlier.map(({ name, sign }) => [name, sign]),
    [["Changelog for 2.3", "done"]],
  );
});

test("a task's sign: archived is done, an open question next, and a failure shows even while it works", () => {
  assert.equal(signOf(withLive({ state: "working", failed: true })), "failed");
  assert.equal(signOf(withLive({ state: "needs", failed: true })), "needs");
  assert.equal(signOf(withLive({ state: "working" })), "working");
  assert.equal(signOf(withLive({ state: "idle" })), "idle");
  assert.equal(signOf(withLive({ state: "needs", failed: true }, true)), "done");
});

test("a working row says what it is doing, the rest their last line, regardless of step counts", () => {
  const { now } = tasksOf(tasks, channels);
  const garden = nth(now, 3);
  const trip = nth(now, 4);

  assert.equal(garden.preview, "Laying out the beds");
  assert.match(trip.preview, /^Booked Pine Hollow/u);
  assert.equal(garden.project, undefined);
  assert.equal("share" in garden, false);
});

test("the sidebar lists every nonarchived channel, even without a workspace", () => {
  assert.deepEqual(
    sidebarChannelsOf(channels),
    channels.filter((channel) => !channel.archived),
  );
  assert.ok(sidebarChannelsOf(channels).length > 1);
});
