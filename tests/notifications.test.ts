import assert from "node:assert/strict";
import test from "node:test";

import { alertOf, registerInOrder } from "../src/live/notifications";
import { resumePath, tasksPath } from "../src/live/resume";

test("a task alert leads to its original question, including on relaunch", () => {
  const ask = "hs_water:19";
  const task = "tk_water";
  const alert = alertOf({ kind: "question", thread: task, ask, aps: { alert: "Question" } });
  assert.deepEqual(alert?.route, { pathname: "/tasks", params: { task, ask } });
  assert.equal(resumePath(null, tasksPath(task, ask)), "/tasks?task=tk_water&ask=hs_water%3A19");

  for (const kind of ["failed", "ready"]) {
    assert.deepEqual(alertOf({ kind, thread: task })?.route, {
      pathname: "/tasks",
      params: { task },
    });
  }
});

test("only typed Chex notification destinations can navigate", () => {
  const channel = "ch_spring";
  const ask = "hs_garden:4";
  assert.deepEqual(alertOf({ kind: "question", thread: channel, ask })?.route, {
    pathname: "/chat",
    params: { channel, ask },
  });
  assert.deepEqual(alertOf({ kind: "reply", thread: channel, url: "https://example.org" })?.route, {
    pathname: "/chat",
    params: { channel },
  });

  for (const payload of [
    undefined,
    { kind: "reply", thread: "ch_bad&demo=call" },
    { kind: "question", thread: "tk_water", ask: "https://example.org" },
    { kind: "other", thread: "tk_water" },
  ]) {
    assert.equal(alertOf(payload), undefined);
  }
});

test("duplicate callbacks, token rotation and disabling notifications stay in order", async () => {
  const writes: (string | null)[] = [];
  const started = Promise.withResolvers<boolean>();
  const finish = Promise.withResolvers<boolean>();

  const register = registerInOrder(async (token) => {
    writes.push(token);
    started.resolve(true);
    await finish.promise;
  });

  const pending = Promise.all([
    register("first"),
    register("first"),
    register("next"),
    register(null),
  ]);

  await started.promise;
  assert.deepEqual(writes, ["first"]);
  finish.resolve(true);
  await pending;
  assert.deepEqual(writes, ["first", "next", null]);
});

test("an unconfirmed registration can be retried with the same token", async () => {
  let tries = 0;

  const register = registerInOrder(async () => {
    tries += 1;

    if (tries === 1) {
      throw new Error("Offline");
    }
  });

  await assert.rejects(register("same"), /Offline/u);
  await register("same");
  assert.equal(tries, 2);
});
