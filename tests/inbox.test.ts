import assert from "node:assert/strict";
import test from "node:test";

import type * as z from "zod/mini";

import { Ask } from "../src/live/asks";
import { reachedBy } from "../src/live/inbox";

const ask = (id: string, kind: Ask["kind"], extra: Partial<z.input<typeof Ask>> = {}): Ask =>
  Ask.parse({
    id,
    kind,
    task: "telegram:-100:1",
    app: "telegram",
    topic: "autofork",
    at: "2026-10-13T07:32:00.000Z",
    question: `${id}?`,
    options: [{ label: "Yes" }, { label: "No" }],
    places: [],
    ...extra,
  });

test("an answer says it cleared buttons only when chex says it settled some, names where only when it missed none, and says what it missed", () => {
  const asked = ask("a", "pick", {
    places: [
      { app: "telegram", place: "General", link: "https://t.me/c/1/2" },
      { app: "voice", place: "Desk setup", call: "call_1" },
    ],
  });

  const sent = { thread: "telegram:-1:2", topic: "chex", settled: 0, missed: 0 };
  assert.equal(reachedBy(asked, undefined), "");
  assert.equal(reachedBy(asked, sent), "");
  assert.equal(reachedBy(asked, { ...sent, settled: 1 }), " and cleared its Telegram buttons");
  assert.equal(
    reachedBy(asked, { ...sent, settled: 1, missed: 1 }),
    " and cleared its buttons. One place was out of reach and still asks it",
  );
  assert.equal(
    reachedBy(ask("b", "pick"), { ...sent, missed: 2 }),
    ". 2 places were out of reach and still ask it",
  );
});
