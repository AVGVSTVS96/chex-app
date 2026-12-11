import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import * as z from "zod/mini";

import {
  ChannelList,
  previewOf,
  shareOf,
  sidebarChannelsOf,
  signOf,
  tasksOf,
} from "../src/live/channels";
import type { Channel, ChannelLive } from "../src/live/channels";
import { nth } from "./nth";

const stand = z
  .record(z.string(), z.unknown())
  .parse(
    JSON.parse(readFileSync(new URL("../scripts/duo-channels.json", import.meta.url), "utf-8")),
  );

const { channels } = ChannelList.parse(stand["/channels?include=archived"]);

const withLive = (live: Partial<ChannelLive>, archived = false): Channel => {
  const row = nth(channels, 1);
  assert.ok(row.live);

  return { ...row, archived, live: { ...row.live, ...live } };
};

test("Tasks lists every channel but General: needs input, stopped, working, then the rest newest first", () => {
  const { now, earlier } = tasksOf(channels);

  assert.deepEqual(
    now.map(({ channel, sign }) => [channel.name, sign]),
    [
      ["Porch lamp", "needs"],
      ["Nightly backup", "failed"],
      ["Garden plan", "working"],
    ],
  );
  assert.deepEqual(
    earlier.map(({ channel, sign }) => [channel.name, sign]),
    [
      ["Crash on launch", "idle"],
      ["Weekend trip", "idle"],
      ["Changelog for 2.3", "done"],
    ],
  );
});

test("a task's sign: archived is done, an open question next, and a failure shows even while it works", () => {
  assert.equal(signOf(withLive({ state: "working", failed: true })), "failed");
  assert.equal(signOf(withLive({ state: "needs", failed: true })), "needs");
  assert.equal(signOf(withLive({ state: "working" })), "working");
  assert.equal(signOf(withLive({ state: "idle" })), "idle");
  assert.equal(signOf(withLive({ state: "needs", failed: true }, true)), "done");
});

test("a working row says what it is doing, the rest their last line; the ring is the share of steps done", () => {
  const { now, earlier } = tasksOf(channels);
  const garden = nth(now, 2);
  const trip = nth(earlier, 1);

  assert.equal(previewOf(garden), "Laying out the beds");
  assert.equal(shareOf(garden), 1 / 3);
  assert.match(previewOf(trip), /^Booked Pine Hollow/u);
  assert.equal(shareOf(trip), 1);
  assert.equal(shareOf(nth(now, 0)), 0);
});

test("the sidebar lists General alone, none of the task topics", () => {
  assert.deepEqual(
    sidebarChannelsOf(channels).map(({ name, kind }) => [name, kind]),
    [["General", "general"]],
  );
});
