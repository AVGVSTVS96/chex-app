import assert from "node:assert/strict";
import test from "node:test";

import {
  byDay,
  callTime,
  callLength,
  callName,
  clock,
  endedSeconds,
  hushed,
  liveEntries,
  putBack,
  timeline,
  withItems,
  CallId,
  CallRecord,
  CallSummary,
} from "../src/live/calls";
import { MediaId } from "../src/live/media";
import { linkLabel, threadLink, threadRoute } from "../src/live/sidebar";
import { nth } from "./nth";

test("a phone call’s turns read as the live transcript, each keeping its place as it grows", () => {
  const turns = [
    { who: "you" as const, at: 1000, text: "is the build" },
    { who: "voice" as const, at: 2500, text: "One sec." },
  ];

  const before = liveEntries({ turns });

  const after = liveEntries({
    turns: [{ ...nth(turns, 0), text: "is the build green?" }, nth(turns, 1)],
  });

  assert.deepEqual(before, [
    { id: "you 1000", role: "user", text: "is the build", startMs: 1000 },
    { id: "voice 2500", role: "assistant", text: "One sec.", startMs: 2500 },
  ]);
  assert.deepEqual(
    after.map((entry) => entry.id),
    before.map((entry) => entry.id),
  );
  assert.equal(
    endedSeconds({ started: "2026-10-14T06:00:00.000Z", ended: "2026-10-14T06:03:05.400Z" }),
    185,
  );
});

const call = (id: string, started: string): CallSummary =>
  CallSummary.parse({
    id,
    started,
    from: "app",
    seconds: 60,
    tasks: 0,
    preview: "Is the build green?",
  });

test("calls group under today, yesterday and earlier, newest first, as chex sends them", () => {
  const now = new Date(2026, 9, 13, 9);

  const days = byDay(
    [
      call("a", new Date(2026, 9, 13, 3, 5).toISOString()),
      call("b", new Date(2026, 9, 13, 1, 31).toISOString()),
      call("c", new Date(2026, 9, 12, 23, 36).toISOString()),
      call("d", new Date(2026, 9, 10, 12).toISOString()),
      call("e", new Date(2026, 8, 30, 12).toISOString()),
    ],
    now,
  );

  assert.deepEqual(
    days.map((day) => [day.label, day.calls.map(({ id }) => id)]),
    [
      ["Today", ["a", "b"]],
      ["Yesterday", ["c"]],
      ["Earlier", ["d", "e"]],
    ],
  );
  assert.equal(callTime(new Date(2026, 9, 10, 12).toISOString(), now), "Sat");
  assert.equal(callTime(new Date(2026, 8, 30, 12).toISOString(), now), "Sep 30");
});

test("a call reads as its title, or your first words until chex names it", () => {
  assert.equal(callName({ title: "Build check", preview: "Is the build green?" }), "Build check");
  assert.equal(callName({ preview: "Is the build green?" }), "Is the build green?");
  assert.equal(callLength(14), "14 sec");
  assert.equal(callLength(13 * 60 + 20), "13 min");
  assert.equal(callLength(49 * 60), "49 min");
  assert.equal(callLength(75 * 60), "1 hr 15 min");
  assert.equal(clock(61_200), "1:01");
});

test("each of chex’s tasks is one marker where it started, showing how it ended up", () => {
  const moments = timeline({
    turns: [
      { who: "you", at: 3000, text: "Make a plan" },
      { who: "voice", at: 9000, text: "Plan’s up." },
    ],
    tasks: [
      { id: "plan", state: "running", at: 4000, text: "writing the plan" },
      { id: "plan", state: "done", at: 12_000, text: "plan page ready" },
    ],
  });

  assert.deepEqual(
    moments.map((moment) => (moment.kind === "task" ? moment.task : moment.kind)),
    ["turn", { id: "plan", state: "done", at: 4000, text: "plan page ready" }, "turn"],
  );
});

test("a call shows when the phone took its audio and when it gave it back", () => {
  const record = {
    id: CallId.parse("live_1"),
    started: "2026-10-13T10:00:00.000Z",
    from: "app" as const,
    summary: "Checked CI and sent the PR to Telegram.",
    waiting: ["Merge the PR"],
    turns: [{ who: "you" as const, at: 1000, text: "Is CI green?" }],
    tasks: [],
    moments: [
      { at: 2000, kind: "say" as const, text: "CI is green." },
      { at: 3000, kind: "paused" as const, text: "Your phone took over the audio" },
      { at: 9000, kind: "resumed" as const, text: "Back on the call" },
    ],
  };

  assert.deepEqual(
    timeline(record).map((moment) => moment.kind),
    ["turn", "mark", "mark"],
  );
});

test("muting chex by voice and calling off a handoff stay in the call’s record as chex wrote them", () => {
  const record = CallRecord.parse({
    id: "live_2",
    started: "2026-11-10T16:00:00.000Z",
    from: "app",
    turns: [],
    tasks: [],
    moments: [
      { at: 1000, kind: "muted", text: "You muted chex" },
      { at: 5000, kind: "unmuted", text: "You unmuted chex" },
      { at: 9000, kind: "stopped", text: "You called it off, so chex stopped" },
    ],
  });

  assert.deepEqual(
    timeline(record).map((moment) => (moment.kind === "mark" ? moment.mark.kind : moment.kind)),
    ["muted", "unmuted", "stopped"],
  );
  assert.equal(hushed(record.moments), false);
  assert.equal(hushed(record.moments?.slice(0, 1)), true);
});

test("a photo or clip you sent a call shows as your turn, live and after, wherever it was sent", () => {
  const sent = {
    turns: [
      { who: "you" as const, at: 1000, text: "Can you see why the internet is out?" },
      { who: "voice" as const, at: 9000, text: "The fourth light is off." },
    ],
    tasks: [],
    moments: [
      { at: 4000, kind: "photo" as const, text: "", media: MediaId.parse("m1") },
      { at: 5000, kind: "say" as const, text: "Looking now." },
    ],
  };

  assert.deepEqual(
    liveEntries(sent).map(({ role, media }) => [role, media?.kind]),
    [
      ["user", undefined],
      ["user", "photo"],
      ["assistant", undefined],
    ],
  );
  assert.deepEqual(
    timeline(sent).map((moment) => moment.kind),
    ["turn", "media", "turn"],
  );
});

test("a link chex sent sits under the voice line that answered, live and after, and an unknown item is left out", () => {
  const link = {
    _tag: "link" as const,
    title: "fix: retry",
    url: "https://github.com/o/r/commit/abc",
  };

  const record = CallRecord.parse({
    id: "live_3",
    started: "2026-11-25T10:00:00.000Z",
    from: "app",
    turns: [
      { who: "you", at: 1000, text: "Push it" },
      { who: "voice", at: 2000, text: "On it." },
      { who: "voice", at: 9000, text: "Pushed, the link is up." },
      { who: "you", at: 12_000, text: "thanks" },
    ],
    tasks: [],
    moments: [
      { at: 8500, kind: "say", text: "Pushed." },
      { at: 8500, kind: "shown", text: "fix: retry", item: link },
      { at: 8600, kind: "shown", text: "a card", item: { _tag: "card", body: "later" } },
    ],
  });

  assert.deepEqual(
    liveEntries(record).map(({ text, item }) => item?.title ?? text),
    ["Push it", "On it.", "Pushed, the link is up.", "fix: retry", "thanks"],
  );
  assert.deepEqual(
    timeline(record).map((moment) => (moment.kind === "item" ? moment.item.title : moment.kind)),
    ["turn", "turn", "turn", "fix: retry", "turn"],
  );
});

test("voice links in live and saved calls open the matching task or channel in the app", () => {
  const record = CallRecord.parse({
    id: "live_3",
    started: "2026-11-25T10:00:00.000Z",
    from: "app",
    turns: [],
    moments: ["chex://task/tk_trip", "chex://channel/ch_garden"].map((url, at) => ({
      at,
      kind: "shown",
      text: "Open",
      item: { _tag: "link", title: "Open", url },
    })),
  });

  const live = liveEntries(record).flatMap(({ item }) => item?.url ?? []);
  const saved = timeline(record).flatMap((entry) => (entry.kind === "item" ? entry.item.url : []));
  assert.deepEqual(live, saved);
  assert.deepEqual(live.map(linkLabel), ["View task", "View channel"]);
  assert.deepEqual(
    live.map((url) => {
      const id = threadLink(url);
      assert.ok(id);

      return threadRoute(id);
    }),
    [
      { pathname: "/tasks", params: { task: "tk_trip" } },
      { pathname: "/chat", params: { channel: "ch_garden" } },
    ],
  );
  assert.equal(threadLink("https://example.com"), undefined);
  assert.equal(threadLink("chex://task/ch_garden"), undefined);
  assert.equal(threadLink("chex://channel/ch_garden/extra"), undefined);
});

test("before the voice answers, a link shows at the end, then moves under the answer", () => {
  const { moments } = CallRecord.parse({
    id: "live_4",
    started: "2026-11-25T10:00:00.000Z",
    from: "app",
    turns: [],
    tasks: [],
    moments: [
      {
        at: 5000,
        kind: "shown",
        text: "PR",
        item: { _tag: "link", title: "PR", url: "https://github.com/o/r/pull/1" },
      },
    ],
  });

  const asked = { id: "u", role: "user" as const, text: "Open a PR", startMs: 1000 };
  const answer = { id: "a", role: "assistant" as const, text: "Opened it.", startMs: 6000 };
  const after = { id: "u2", role: "user" as const, text: "great", startMs: 6500 };

  assert.deepEqual(
    withItems([asked], moments).map(({ id }) => id),
    ["u", "item 5000 0"],
  );
  assert.deepEqual(
    withItems([asked, answer, after], moments).map(({ id }) => id),
    ["u", "a", "item 5000 0", "u2"],
  );
});

const callOn = (id: string, day: number) => call(id, new Date(2026, 9, day, 9).toISOString());
const idsOf = (calls: CallSummary[]) => calls.map(({ id }) => id);

test("a call that wouldn’t delete goes back where it sat, newest first", () => {
  const [c, b, a] = [callOn("c", 14), callOn("b", 13), callOn("a", 12)];
  assert.deepEqual(idsOf(putBack([c, a], b)), ["c", "b", "a"]);
  assert.deepEqual(idsOf(putBack([b, a], c)), ["c", "b", "a"]);
  assert.deepEqual(idsOf(putBack([c, b], a)), ["c", "b", "a"]);
});
