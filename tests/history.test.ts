import assert from "node:assert/strict";
import test from "node:test";

import { createChex } from "../src/chex/api";
import { createClient } from "../src/chex/client";
import { ChannelId } from "../src/live/channels";
import { needsRefresh, prepend, withLatest, refreshEarlier } from "../src/live/history";
import { createOutbox } from "../src/live/outbox";
import { Chat } from "../src/live/tasks";
import type { ChatTurn } from "../src/live/tasks";
import { threadOf } from "../src/live/thread";

const turn = (i: number): ChatTurn => ({ id: String(i), from: "me", text: "Same text" });

const page = (turns: ChatTurn[], before?: string, version = 1) =>
  Chat.parse({
    session: "hs_history",
    run: 0,
    version,
    sends: true,
    total: 1005,
    waiting: [],
    before,
    turns,
  });

const ask = {
  ...turn(2),
  ask: {
    id: "q2",
    question: "Publish?",
    options: ["Yes", "No"],
    state: "open" as const,
    multiple: false,
  },
};

test("reach the first message through as many pages as necessary, with stable identities", () => {
  const all = Array.from({ length: 1005 }, (_, i) => (i === 2 ? ask : turn(i)));
  let view = page([ask, ...all.slice(805)], "805");
  const firstKey = threadOf(view, []).at(-1)?.key;

  for (let end = 805; end > 0; end -= 200) {
    const start = Math.max(0, end - 200);
    assert.equal(view.before, String(end));

    const next = prepend(
      view,
      page(all.slice(start, end), start === 0 ? undefined : String(start)),
    );

    assert.ok(next);
    view = next;
    assert.equal(view.turns.filter((entry) => entry.id === ask.id).length, 1);
    assert.equal(threadOf(view, []).at(-1)?.key, firstKey);
  }

  assert.equal(view.before, undefined);
  assert.deepEqual(
    view.turns.map((entry) => entry.id),
    all.map((entry) => entry.id),
  );
  assert.equal(
    threadOf(view, []).some((entry) => entry.kind === "earlier"),
    false,
  );
});

test("a reply arriving during a read neither duplicates nor skips the boundary", () => {
  const start = { ...page([ask, turn(5), turn(6)], "5"), total: 6 };
  const changed = { ...page([ask, turn(6), turn(7)], "6", 2), total: 7 };
  const view = withLatest(start, changed);
  const next = prepend(view, page([turn(3), turn(4)], "3"));
  assert.ok(next);
  assert.equal(next.version, 2);
  assert.deepEqual(
    next.turns.map((item) => item.id),
    ["2", "3", "4", "5", "6", "7"],
  );
  assert.equal(next.before, "3");

  const done = prepend(next, page([turn(1), ask]));
  assert.ok(done);
  const newer = { ...page([turn(7), turn(8)], "7", 3), total: 8 };
  const final = withLatest(done, newer);
  assert.equal(final, newer);
  assert.equal(prepend(final, page([turn(1), ask])), undefined);
  const resolved = { ...ask, ask: { ...ask.ask, state: "answered" as const, choices: ["Yes"] } };

  const settled = prepend(
    final,
    page([turn(1), resolved, turn(3), turn(4), turn(5), turn(6)], undefined, 3),
  );

  assert.ok(settled);
  assert.equal(settled.before, undefined);
  assert.equal(settled.turns.length, 8);
  assert.deepEqual(settled.turns[1]?.ask?.choices, ["Yes"]);
});

test("an earlier page can settle a pinned question before the live poll catches up", () => {
  const live = { ...page([ask, turn(3)], "3"), total: 3 };
  const dismissed = { ...ask, ask: { ...ask.ask, state: "dismissed" as const } };
  const earlier = page([turn(1), dismissed], undefined, 2);
  const loaded = prepend(live, earlier);
  assert.ok(loaded);
  assert.equal(loaded.turns[1]?.ask?.state, "dismissed");
  const updated = withLatest(loaded, { ...live, version: 2, turns: [turn(3)] });
  assert.deepEqual(updated.turns, loaded.turns);
});

test("a late event above a loaded page makes the earlier gap accessible again", () => {
  const old = { ...page([turn(1), turn(3), turn(4)]), total: 3 };
  const live = { ...page([turn(3), turn(4)], "3", 2), total: 4 };
  const refreshed = withLatest(old, live);
  assert.equal(refreshed.before, "3");
  const all = prepend(refreshed, page([turn(1), turn(2)]));
  assert.deepEqual(
    all?.turns.map((item) => item.id),
    ["1", "2", "3", "4"],
  );
});

test("Stop discards held turns from older pages and rejects their late responses", () => {
  const older = page([turn(1), turn(2)]);
  const recent = page([turn(3), turn(4)], "3");
  const loaded = prepend(recent, older);
  assert.ok(loaded);
  const stopped = { ...recent, run: 1, version: 2 };
  const final = withLatest(loaded, stopped);
  assert.equal(final, stopped);
  assert.equal(prepend(final, older), undefined);

  const current = {
    ...stopped,
    turns: [{ ...turn(1), cancelled: true }, turn(2)],
    before: undefined,
  };

  assert.equal(prepend(final, current)?.turns[0]?.cancelled, true);
});

test("loading a receipt from an older page clears a retry after a lost response", async () => {
  const id = ChannelId.parse("ch_1");
  const recent = page([turn(3)], "3");
  assert.ok(recent.session && recent.run !== undefined);
  const outbox = createOutbox(async () => ({ why: "Offline", again: true }));
  await outbox.send(id, {
    id,
    session: recent.session,
    run: recent.run,
    text: "Same text",
    media: [],
  });
  outbox.reconcile(id, recent);
  const [pending] = outbox.read(id);
  assert.ok(pending?.failed);
  const loaded = prepend(recent, page([{ ...turn(1), key: `app:${pending.key}` }, turn(2)]));
  assert.ok(loaded);
  outbox.reconcile(id, loaded);
  assert.deepEqual(outbox.read(id), []);
});

test("never join unrelated conversations, gaps or a page which did not advance", () => {
  const recent = page([turn(5)], "5");
  const another = Chat.parse({ ...recent, session: "hs_another" });
  assert.equal(prepend(recent, another), undefined);
  assert.equal(prepend(recent, recent), undefined);
  assert.equal(prepend(recent, page([])), undefined);
  const gap = page([turn(44)], "44", 2);
  assert.equal(withLatest(recent, gap), gap);
  assert.equal(withLatest(recent, another), another);
});

test("the app encodes the exact earlier cursor separately from a live poll", async () => {
  const api = createChex(
    createClient({
      url: "https://example.com",
      fetch: async (url) => {
        assert.equal(url, "https://example.com/channels/ch_1/chat?before=task%3Ahs_%2B%3A40");

        return Response.json(page([turn(12)], "12"));
      },
    }),
  );

  const result = await api.chat.earlier(ChannelId.parse("ch_1"), "task:hs_+:40");
  assert.equal(result.before, "12");
});

test("renaming a project refreshes the loaded General notice without losing the reading range", async () => {
  const view = { ...page([turn(1), turn(2), turn(3)]), history: "0/0", total: 3 };
  const latest = { ...page([turn(3)], "3"), history: "0/1", total: 3 };
  const newer = { ...page([{ ...turn(1), text: "Greenhouse" }, turn(2)]), history: latest.history };
  assert.equal(prepend(latest, { ...newer, history: view.history }), undefined);

  const result = await refreshEarlier(view, latest, async (before) => {
    assert.equal(before, "3");

    return newer;
  });

  assert.equal(result.turns[0]?.text, "Greenhouse");
  assert.deepEqual(
    result.turns.map((t) => t.id),
    ["1", "2", "3"],
  );
});

test("only a settled delivery outside the latest page needs its older row refreshed", () => {
  const view = {
    ...page([turn(1), turn(2), turn(3)]),
    waiting: [{ id: "1", key: "app:1", text: "same", at: "" }],
  };

  const next = page([turn(3)], "3");
  assert.equal(needsRefresh(view, next), true);
  assert.equal(needsRefresh(view, { ...next, waiting: view.waiting }), false);
  assert.equal(needsRefresh(view, page([turn(1), turn(2), turn(3)])), false);
});
