import assert from "node:assert/strict";
import test from "node:test";

import { chatPath, resumePath, tasksPath } from "../src/live/resume";

test("relaunch and Hangar restore the project and its open thread together", () => {
  const path = chatPath("ch_travel", "tk_flights");
  assert.equal(path, "/chat?channel=ch_travel&thread=tk_flights");

  const question = chatPath(undefined, "tk_water", "hs_water:19");
  assert.equal(question, "/chat?thread=tk_water&ask=hs_water%3A19");

  for (const link of [null, "com.shahidy.chexapp-841://"]) {
    const locations: string[] = [
      path,
      question,
      chatPath(),
      chatPath("ch_travel"),
      chatPath("ch_general", null, "hs_here:4"),
      chatPath("ch_travel", null, "hs_there:19"),
      chatPath(undefined, "ch_travel"),
      tasksPath(),
      tasksPath("tk_lamp"),
    ];

    for (const where of locations) {
      assert.equal(resumePath(link, where), where);
    }
  }
});

test("links to a call, General or a specific task take priority over the last screen", () => {
  for (const link of [
    "chexapp:///",
    "chexapp:///?open=call",
    "chexapp:///chat",
    "chexapp:///tasks?task=tk_new",
  ]) {
    assert.equal(resumePath(link, tasksPath("tk_previous")), undefined);
  }
});

test("first launch and invalid destinations keep the normal start screen", () => {
  for (const path of [
    undefined,
    "/",
    "/?demo=call",
    "https://example.org",
    "/chat?channel=ch_a&demo=call",
    "/tasks?task=ch_wrong",
    tasksPath("tk_a&demo=call"),
  ]) {
    assert.equal(resumePath(null, path), undefined);
  }
});
