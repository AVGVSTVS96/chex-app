import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate as settle } from "node:timers/promises";

import { keptChats } from "../src/live/kept-chats";
import { Chat } from "../src/live/tasks";

const chatAt = (version: number) =>
  Chat.parse({ version, sends: true, total: 0, turns: [], waiting: [] });

const device = () => {
  const saved = new Map<string, string>();

  const open = () =>
    keptChats({
      restore: async (key, schema) => {
        const found = saved.get(key);

        return found === undefined ? undefined : schema.safeParse(JSON.parse(found)).data;
      },
      store: (key, value) => {
        saved.set(key, JSON.stringify(value));
      },
      forget: (key) => {
        saved.delete(key);
      },
    });

  return { saved, open };
};

test("a chat opens from its last messages after relaunch", async () => {
  const { open } = device();
  open().save("garden", chatAt(3));
  await settle();
  const garden = await open().load("garden");
  assert.equal(garden?.version, 3);
  assert.equal(await open().load("trip"), undefined);
});

test("only the 20 latest chats stay on the device, counting ones kept before relaunch", async () => {
  const { saved, open } = device();
  const first = open();

  for (let i = 0; i < 20; i += 1) {
    first.save(`chat-${i}`, chatAt(i));
  }

  first.save("chat-0", chatAt(100));
  await settle();
  const next = open();
  next.save("new", chatAt(1));
  await settle();

  assert.equal(await next.load("chat-1"), undefined);
  const newest = await next.load("chat-0");
  assert.equal(newest?.version, 100);
  assert.equal(saved.size, 21);
});
