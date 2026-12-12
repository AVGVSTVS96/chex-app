import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate as settle } from "node:timers/promises";

import { createPendingTracker, hrefOf, isStandIn, startPeekBridge } from "../src/chex/peek";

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
  assert.equal(isStandIn("https://chex.example.com", "check"), false);
  assert.equal(isStandIn(undefined, "check"), false);
});

test("hrefOf extracts path and query for deep links and keeps relative paths", () => {
  assert.equal(hrefOf("chexapp:///"), "/");
  assert.equal(hrefOf("chexapp:///tasks?task=hs_trip"), "/tasks?task=hs_trip");
  assert.equal(hrefOf("chexapp:///?open=settings"), "/?open=settings");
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

  assert.equal(await tracker.waitSettled(40), true);
  assert.equal(stage, 2);
});

test("peek reports an unsettled screen when a request outlives the deadline", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  const tracker = createPendingTracker(async () => {});
  const replies: unknown[] = [];

  const stop = startPeekBridge({
    url: "https://127.0.0.1:8799",
    token: "check",
    fetch: async (url, init) => {
      if (url === "https://127.0.0.1:8799/__peek/ready") {
        replies.push(await new Response(init?.body).json());
        stop();

        return new Response(null, { status: 204 });
      }

      return Response.json({ id: "held", action: "go", url: "/chat" });
    },
    reload: async () => {},
    onGo: async () => {
      tracker.track(1);
    },
    waitSettled: tracker.waitSettled,
  });

  t.after(stop);
  await settle();
  t.mock.timers.tick(12_000);
  await settle();
  assert.deepEqual(replies, [{ id: "held", settled: false }]);
});

test("a late response still needs the full quiet interval before capture", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  const tracker = createPendingTracker(async () => {});
  tracker.track(1);
  const result = tracker.waitSettled(180);
  await settle();
  t.mock.timers.tick(11_900);
  tracker.track(-1);
  assert.equal(await result, false);
});
