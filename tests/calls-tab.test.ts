import assert from "node:assert/strict";
import test from "node:test";

import { arrange, settingsSplit, stageOf } from "../src/calls/arrange";
import { sceneOf } from "../src/calls/scene";
import { captionOf, liveMeta, pastMeta } from "../src/calls/words";
import { CallId } from "../src/live/calls";
import type { CallSummary } from "../src/live/calls";
import type { Room } from "../src/screens/window";
import { calls, metrics, pages, touch } from "../src/ui/tokens";

const NONE = { top: 0, right: 0, bottom: 0, left: 0 };

const room = (width: number, height: number, fold?: Room["fold"]): Room => ({
  size: { width, height },
  insets: NONE,
  regular: false,
  fold,
  occlusions: [],
});

const COVER = room(380, 678);
const COVER_SIDE = room(592, 466);
const OPEN = room(865, 669, { x: pages.leading });
const OPEN_SIDE = room(669, 951, { y: 475 });

test("the cover is one page; a fold gives the call and its words a page each, side by side upright and one over the other on its side", () => {
  assert.equal(arrange(COVER, true).shape, "one");
  assert.equal(arrange(COVER, true).words, undefined);
  assert.equal(arrange(COVER_SIDE, true).shape, "side");
  const open = arrange(OPEN, true);
  assert.equal(open.shape, "pages");
  assert.equal(open.call.width, pages.leading);
  assert.deepEqual(open.words, { x: pages.leading, y: 0, width: pages.trailing, height: 669 });
  const side = arrange(OPEN_SIDE, false);
  assert.equal(side.shape, "halves");
  assert.equal(side.call.height, 475);
  assert.deepEqual(side.words, { x: 0, y: 475, width: 669, height: 476 });
});

test("Call chex sits 42 above the cover's foot and 34 open, and the controls just above a fold that crosses the page", () => {
  assert.equal(stageOf(arrange(COVER, true), false).controls, 678 - 42 - touch.call);
  assert.equal(stageOf(arrange(OPEN, true), false).controls, 669 - 34 - touch.call);
  assert.equal(stageOf(arrange(COVER, true), true).controls, 678 - 42 - metrics.tool);
  assert.equal(stageOf(arrange(OPEN_SIDE, false), true).controls, 475 - 23 - metrics.tool);
});

test("the orb is centered in what the top row and the foot leave, 7 high, and on a call makes room for the words under it", () => {
  const idle = stageOf(arrange(COVER, true), false);
  assert.deepEqual(idle.orb, { x: 190, y: 305 });
  assert.equal(idle.caption, undefined);
  const live = stageOf(arrange(COVER, true), true);
  assert.deepEqual(live.orb, { x: 190, y: 233 });
  assert.equal(live.caption?.top, 233 + calls.orb.size / 2 + calls.caption.under);
  assert.equal(live.caption?.width, 300);
});

test("on its side the cover is too short to stack, so the orb takes the leading half and the words sit beside it", () => {
  const live = stageOf(arrange(COVER_SIDE, true), true);
  assert.equal(live.orb.x, 148);
  assert.equal(live.caption?.x, 296);
  assert.equal(live.caption?.under, false);
  assert.equal(stageOf(arrange(COVER_SIDE, true), false).orb.x, 296);
});

test("where the words have a page of their own, the stage carries no caption", () => {
  assert.equal(stageOf(arrange(OPEN, true), true).caption, undefined);
  assert.equal(stageOf(arrange(OPEN_SIDE, false), true).caption, undefined);
});

test("settings follows the local fold and only shares a flat landscape screen proportionally", () => {
  assert.equal(settingsSplit(OPEN, 44), arrange(OPEN, true).words?.x);
  assert.equal(settingsSplit(room(810, 660, { x: 393 }), 44), 393);
  assert.equal(settingsSplit(COVER_SIDE, 44), COVER_SIDE.size.width * 0.4);
  assert.equal(settingsSplit(COVER, 44), undefined);
  assert.equal(settingsSplit(OPEN_SIDE, 44), undefined);
});

const A = CallId.parse("a");
const LIVE = CallId.parse("live-id");
const OTHER = CallId.parse("other");

const past: CallSummary[] = [
  {
    id: A,
    started: "2026-12-02T09:00:00",
    from: "app",
    seconds: 1,
    tasks: 0,
    preview: "",
  },
];

const before = { on: false, live: undefined, past, both: false };
const during = { ...before, on: true, live: LIVE };

test("a transcript on the cover owns Back only while it can be shown", () => {
  assert.deepEqual(sceneOf(undefined, A, during), {
    shown: past[0],
    covered: true,
    back: "transcript",
    viewing: A,
    highlighted: A,
  });
  assert.deepEqual(sceneOf(undefined, A, { ...during, past: [] }), {
    shown: undefined,
    covered: false,
    back: undefined,
    viewing: null,
    highlighted: "live",
  });
  assert.equal(sceneOf(undefined, null, before).shown, undefined);
  assert.equal(sceneOf(undefined, null, during).shown, undefined);
  assert.equal(sceneOf(undefined, "live", during).shown, "live");
  assert.equal(sceneOf(undefined, LIVE, during).shown, "live");
  assert.equal(sceneOf(undefined, "live", before).back, undefined);
});

test("a fold changes placement without losing a selection or selecting a fallback", () => {
  const open = sceneOf(undefined, A, { ...during, both: true });
  assert.deepEqual(open, {
    shown: past[0],
    covered: false,
    back: undefined,
    viewing: A,
    highlighted: A,
  });
  assert.equal(sceneOf(undefined, open.viewing, during).back, "transcript");
  const missing = sceneOf(undefined, OTHER, { ...before, both: true });
  assert.deepEqual(missing, {
    shown: past[0],
    covered: false,
    back: undefined,
    viewing: null,
    highlighted: A,
  });
  assert.equal(sceneOf(undefined, missing.viewing, before).shown, undefined);
  assert.equal(sceneOf(undefined, OTHER, { ...during, both: true }).shown, "live");
  assert.equal(sceneOf(undefined, null, { ...before, both: true, past: [] }).shown, undefined);
});

test("history, settings and voice each take precedence over the transcript until closed", () => {
  for (const panel of ["calls", "settings", "voice"] as const) {
    const scene = sceneOf(panel, A, during);
    assert.equal(scene.back, panel);
    assert.equal(sceneOf(undefined, scene.viewing, during).back, "transcript");
  }
});

const said = (role: "user" | "assistant", text: string, startMs: number) => ({
  id: `${role} ${startMs}`,
  role,
  text,
  startMs,
});

test("the caption is one exchange: what chex is saying under what it answers, or what you just said", () => {
  assert.deepEqual(captionOf([]), { turn: undefined, you: undefined, chex: undefined });
  const asked = [said("assistant", "Hi.", 0), said("user", " what's up? ", 1)];
  assert.deepEqual(captionOf(asked), { turn: "user 1", you: "what's up?", chex: undefined });
  assert.deepEqual(
    captionOf([...asked, said("assistant", "Two workers.", 2), said("user", " ", 3)]),
    {
      turn: "assistant 2",
      you: "what's up?",
      chex: "Two workers.",
    },
  );
});

test("a call's meta says since when and how many tasks, and a past call's its day, length, tasks and a bad ending", () => {
  assert.equal(liveMeta(undefined, 1), "1 task");
  assert.equal(liveMeta(undefined, 0), "");

  const call: CallSummary = {
    id: A,
    started: "2026-12-02T09:00:00",
    ended: "2026-12-02T09:27:00",
    end: "dropped",
    from: "app",
    title: "Standup notes",
    seconds: 27 * 60,
    tasks: 1,
    preview: "",
  };

  const meta = pastMeta(call, new Date("2026-12-05T12:00:00"));
  assert.deepEqual(meta, { text: "Wed · 27 min · 1 task", ending: "Dropped", bad: true });
  assert.equal(
    pastMeta({ ...call, end: "you" }, new Date("2026-12-05T12:00:00")).ending,
    undefined,
  );
});
