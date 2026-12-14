import assert from "node:assert/strict";
import test from "node:test";

import { activityOutcome, activityState, controlCall } from "../src/call/activity";

test("only the active call's own Live Activity can mute it or hang up", () => {
  const actions: string[] = [];

  const session = {
    toggleMute: () => {
      actions.push("mute");
    },
    stop: async () => {
      actions.push("end");
    },
  };

  controlCall(session, undefined, { source: "old", target: "end" });
  controlCall(session, "current", { source: "old", target: "end" });
  controlCall(session, "current", { source: "other", target: "mute" });
  controlCall(session, "current", { source: "current", target: "other" });
  assert.deepEqual(actions, []);

  controlCall(session, "current", { source: "current", target: "mute" });
  controlCall(session, "current", { source: "current", target: "end" });
  assert.deepEqual(actions, ["mute", "end"]);
});

test("a paused, reconnecting, or ending call never looks live on the Lock Screen", () => {
  const mic = { muted: false, interrupted: false };
  const live = { ...mic, status: "connected" } as const;
  assert.equal(activityState({ ...mic, status: "connecting" }), "connecting");
  assert.equal(activityState(live), "live");
  assert.equal(activityState({ ...live, muted: true }), "muted");
  assert.equal(activityState({ ...live, interrupted: true }), "paused");
  assert.equal(activityState({ ...live, status: "reconnecting", muted: true }), "reconnecting");
  assert.equal(activityState({ ...live, status: "disconnecting" }), "ending");
  assert.equal(activityState({ ...mic, status: "idle" }), "ended");
  assert.equal(activityState({ ...mic, status: "error" }), "ended");
});

test("the final banner includes duration only for calls that connected", () => {
  assert.deepEqual(activityOutcome({ ending: "dropped", elapsedSeconds: 724 }, 1000), {
    outcome: "Call dropped · 12:04",
    bad: true,
  });
  assert.deepEqual(activityOutcome({ ending: "no-connect", elapsedSeconds: 0 }, 0), {
    outcome: "Couldn’t connect",
    bad: true,
  });
  assert.deepEqual(activityOutcome({ ending: null, elapsedSeconds: 0 }, 0), {
    outcome: "Call ended",
  });
});
