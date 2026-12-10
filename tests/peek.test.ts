import assert from "node:assert/strict";
import test from "node:test";

import { createPendingTracker, hrefOf, isStandIn } from "../src/hex/peek";

const tick = async () => {
  // oxlint-disable-next-line promise/avoid-new -- simulates an animation frame in Node tests
  await new Promise<void>((resolve) => {
    setTimeout(resolve, 5);
  });
};

test("isStandIn matches only the loopback stand-in paired with the check token", () => {
  assert.equal(isStandIn("https://127.0.0.1:8799", "check"), true);
  assert.equal(isStandIn("https://127.0.0.1:8800/", "check"), true);
  assert.equal(isStandIn("https://127.0.0.1:8799", "real-token"), false);
  assert.equal(isStandIn("https://hex.example.com", "check"), false);
  assert.equal(isStandIn(undefined, "check"), false);
});

test("hrefOf extracts path and query for deep links and keeps relative paths", () => {
  assert.equal(hrefOf("hexvoice:///"), "/");
  assert.equal(hrefOf("hexvoice:///tasks?task=hs_trip"), "/tasks?task=hs_trip");
  assert.equal(hrefOf("hexvoice:///?open=settings"), "/?open=settings");
  assert.equal(hrefOf("/chat"), "/chat");
});

test("waitSettled waits through chained in-flight requests", async () => {
  const tracker = createPendingTracker(tick);
  let stage = 0;

  tracker.track(1);
  setTimeout(() => {
    stage = 1;
    tracker.track(-1);
    setTimeout(() => {
      tracker.track(1);
      setTimeout(() => {
        stage = 2;
        tracker.track(-1);
      }, 20);
    }, 10);
  }, 15);

  await tracker.waitSettled(40);
  assert.equal(stage, 2);
});
