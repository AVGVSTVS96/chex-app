import assert from "node:assert/strict";
import test from "node:test";

import type * as z from "zod/mini";

import { Ask } from "../src/live/asks";

const ask = (id: string, kind: Ask["kind"], extra: Partial<z.input<typeof Ask>> = {}): Ask =>
  Ask.parse({
    id,
    kind,
    task: "telegram:-100:1",
    app: "telegram",
    topic: "autofork",
    at: new Date(2026, 9, 13, 7, 32).toISOString(),
    question: `${id}?`,
    options: [{ label: "Yes" }, { label: "No" }],
    places: [],
    ...extra,
  });

test("an ask chex's check took up keeps the ids it was listed under, so what was typed on them follows it", () => {
  const taken = ask("check:twilio", "yesno", { was: ["telegram:-100:1:7", "telegram:-100:1:8"] });
  assert.deepEqual(taken.was, ["telegram:-100:1:7", "telegram:-100:1:8"]);
  assert.equal(ask("telegram:-100:1:7", "yesno").was, undefined);
});
