import assert from "node:assert/strict";
import test from "node:test";

import { sidebarPlace } from "../src/screens/sidebar-place";
import type { Room } from "../src/screens/window";

const room = (width: number, more: Partial<Room> = {}): Room => ({
  size: { width, height: 900 },
  insets: { top: 59, right: 0, bottom: 34, left: 0 },
  regular: false,
  occlusions: [],
  ...more,
});

test("on the upright cover the sidebar leaves a slice of the app in view", () => {
  const cover = room(466, { bar: "right", insets: { top: 59, right: 84, bottom: 34, left: 0 } });

  assert.deepEqual(sidebarPlace(cover), { width: 360, top: 59, leading: 0, bottom: 34 });
});

test("a narrow window gives the sidebar its share", () => {
  assert.equal(sidebarPlace(room(360)).width, 281);
});

test("a side column on the left widens the sidebar by its inset, and the content starts past it", () => {
  const left = room(466, { bar: "left", insets: { top: 59, right: 0, bottom: 34, left: 84 } });

  assert.deepEqual(sidebarPlace(left), { width: 382, top: 59, leading: 84, bottom: 34 });
});
