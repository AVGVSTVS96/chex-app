import assert from "node:assert/strict";
import test from "node:test";

import type * as z from "zod/mini";

import { taskTime, TaskRow } from "../src/live/tasks";

const now = new Date(2026, 9, 13, 10, 0);

const at = (hours: number, minutes = 0, day = 13) =>
  new Date(2026, 9, day, hours, minutes).toISOString();

const row = (
  name: string,
  state: TaskRow["state"],
  when = at(9),
  extra: Partial<z.input<typeof TaskRow>> = {},
): TaskRow =>
  TaskRow.parse({
    id: `telegram:${name}`,
    app: "telegram",
    name,
    place: name,
    state,
    running: state === "working",
    line: `${name} line`,
    since: when,
    at: when,
    agents: [],
    track: [],
    ...extra,
  });

test("a row says how long it has worked, or since when it waited or finished", () => {
  assert.equal(taskTime(row("voiceapp", "working", at(9, 46)), now), "14 min");
  assert.equal(taskTime(row("Films", "working", at(8, 0)), now), "2 hr");
  assert.match(taskTime(row("autofork", "needs", at(8, 30)), now), /^8:30\sAM$/u);
  assert.match(taskTime(row("Cloud", "needs", at(9, 0, 11)), now), /Oct 11|11 Oct/u);
});
