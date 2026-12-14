import assert from "node:assert/strict";
import test from "node:test";

import { taskTime } from "../src/live/tasks";

const now = new Date(2026, 9, 13, 10, 0);

const at = (hours: number, minutes = 0, day = 13) =>
  new Date(2026, 9, day, hours, minutes).toISOString();

const row = (state: "working" | "needs", when: string) => ({ state, since: when, at: when });

test("a row says how long it has worked, or since when it waited or finished", () => {
  assert.equal(taskTime(row("working", at(9, 46)), now), "14 min");
  assert.equal(taskTime(row("working", at(8, 0)), now), "2 hr");
  assert.match(taskTime(row("needs", at(8, 30)), now), /^8:30\sAM$/u);
  assert.match(taskTime(row("needs", at(9, 0, 11)), now), /Oct 11|11 Oct/u);
});
