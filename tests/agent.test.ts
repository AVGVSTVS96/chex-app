import assert from "node:assert/strict";
import test from "node:test";

import { effortName, familyOf, switchTo } from "../src/live/agent";

const neon = {
  harness: "antigravity",
  model: "gemini-4-neon",
  name: "Gemini 4 Neon",
  efforts: ["low", "medium", "high", "xhigh"],
};

test("choosing a model keeps the effort, or the most it has", () => {
  const astra = { harness: "codex", model: "gpt-6.3-astra" };

  assert.equal(switchTo(neon, { ...astra, effort: "medium" }).effort, "medium");
  assert.deepEqual(switchTo(neon, { ...astra, effort: "max" }), {
    harness: "antigravity",
    model: "gemini-4-neon",
    effort: "xhigh",
  });
});

test("each model has a one-word name", () => {
  assert.deepEqual(["Opus 5.6", "Gemini 4 Neon", "GPT-6.3 Astra", "o9"].map(familyOf), [
    "Opus",
    "Neon",
    "Astra",
    "o9",
  ]);
  assert.equal(effortName("xhigh"), "Extra high");
});
