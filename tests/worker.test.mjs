import assert from "node:assert/strict";
import test from "node:test";

import { startLocalChex } from "../scripts/duo-local.mjs";
import { createChex } from "../src/chex/api.ts";
import { createClient, RefusedError } from "../src/chex/client.ts";
import { quoteOf, said } from "../src/live/chat.ts";
import { createComposerStorage } from "../src/live/composer-storage.ts";
import { linesOf } from "../src/live/general.ts";
import { prepend, withLatest } from "../src/live/history.ts";
import { createOutbox } from "../src/live/outbox.ts";
import { writeTarget } from "../src/live/read.ts";
import { selectionOf } from "../src/live/sidebar.ts";

const stale = (error) => error instanceof RefusedError && error.status === 409;

const device = () => {
  let saved = null;

  return (post = async () => assert.fail("a relaunch must never resend")) => {
    const { savedOutbox, saveOutbox } = createComposerStorage(
      {
        read: () => saved,
        save: (json) => {
          saved = json;
        },
        mediaDirectory: "file:///media/",
        prune: () => {},
        warn: () => assert.fail("could not save outbox"),
      },
      {},
    );

    return createOutbox(post, savedOutbox, saveOutbox);
  };
};

test(
  "General reaches the first turn across pages while another send arrives",
  { timeout: 30_000 },
  async (t) => {
    const worker = await startLocalChex();
    t.after(worker.close);
    const { url, token, general } = worker;
    const api = createChex(createClient({ url, token, fetch }));
    const read = async () => await api.chat.read(general.id);
    const first = await read();
    const target = writeTarget(general, first);

    const send = async (i) => {
      await api.chat.send(target, `Item ${i}`, `item-${i}`);
    };

    for (let i = 1; i <= 210; i += 1) {
      // oxlint-disable-next-line no-await-in-loop -- the sender's order is what we check below
      await send(i);
    }

    let chat = await read();
    assert.ok(chat.before);
    const earlier = await api.chat.earlier(general.id, chat.before);
    await send(211);
    chat = prepend(withLatest(chat, await read()), earlier);

    while (chat.before) {
      // oxlint-disable-next-line no-await-in-loop -- each page supplies the next cursor
      chat = prepend(chat, await api.chat.earlier(general.id, chat.before));
    }

    assert.equal(chat.turns[0].id, first.turns[0].id);
    assert.equal(new Set(chat.turns.map((turn) => turn.id)).size, chat.total);
    assert.deepEqual(
      chat.turns.filter((turn) => turn.text.startsWith("Item ")).map((turn) => turn.text),
      Array.from({ length: 211 }, (_, i) => `Item ${i + 1}`),
    );
  },
);

test(
  "Stop blocks a request in transit and starting fresh on another device retires offline retries",
  { timeout: 20_000 },
  async (t) => {
    const worker = await startLocalChex();
    t.after(worker.close);
    const { url, token, general } = worker;
    const api = createChex(createClient({ url, token, fetch }));
    const before = await api.chat.read(general.id);
    const target = writeTarget(general, before);
    const submitted = Promise.withResolvers();
    const forward = Promise.withResolvers();

    const delayed = createChex(
      createClient({
        url,
        token,
        fetch: async (href, { signal, ...request }) => {
          // WHY: an intermediary already has the request when the phone aborts.
          submitted.resolve();
          await forward.promise;
          assert.equal(signal.aborted, true);

          return await fetch(href, request);
        },
      }),
    );

    const controller = new AbortController();

    const late = delayed.chat.send(
      target,
      "Place the order.",
      "late",
      [],
      undefined,
      controller.signal,
    );

    await submitted.promise;
    controller.abort();
    await api.chat.stop(target);
    forward.resolve();
    await assert.rejects(late, stale);
    const stopped = await api.chat.read(general.id);
    assert.equal(stopped.session, before.session);
    assert.deepEqual(stopped.turns, before.turns);

    const next = writeTarget(general, stopped);
    const launch = device();
    const outbox = launch(async () => ({ why: "Offline", again: true }));
    await outbox.send(general.id, { ...next, text: "Order tulips.", media: [] });
    const [offline] = outbox.read(general.id);
    await api.chat.fresh(next, "reset");
    await api.chat.fresh(next, "reset");
    const fresh = await api.chat.read(general.id);
    assert.equal(fresh.run, stopped.run + 1);
    const restored = launch();

    restored.reconcile(general.id, fresh);
    const [retired] = restored.read(general.id);
    assert.equal(retired.failed.again, false);
    await restored.retry(general.id, retired);
    await assert.rejects(api.chat.send(offline, offline.text, offline.key), stale);
    await assert.rejects(api.chat.fresh(offline, "late-reset", "Order lilies."), stale);
    const unchanged = await api.chat.read(general.id);
    assert.deepEqual(unchanged.turns, before.turns);
    await api.chat.send(writeTarget(general, fresh), "Choose again.", "current");
    await assert.rejects(api.chat.fresh(next, "late-bare-reset"), stale);
    await assert.rejects(api.chat.stop(next), stale);
    const current = await api.chat.read(general.id);
    assert.equal(current.run, fresh.run);
    assert.ok(current.turns.some((turn) => turn.text === "Choose again."));
  },
);

test(
  "a project forwards its question to General and a reply survives a lost acknowledgement and relaunch",
  { timeout: 20_000 },
  async (t) => {
    const worker = await startLocalChex();
    t.after(worker.close);

    let loseResponse = true;

    const api = createChex(
      createClient({
        url: worker.url,
        token: worker.token,
        fetch: async (url, init) => {
          const response = await fetch(url, init);

          if (loseResponse && init.method === "POST" && response.status === 204) {
            loseResponse = false;
            throw new TypeError("fetch failed");
          }

          return response;
        },
      }),
    );

    const { channels } = await api.channels.list();
    const { channel: general, named } = selectionOf(channels, null);
    const [project] = named;
    assert.equal(general.kind, "general");
    assert.equal(project.name, "Flower order");

    const { turns } = await api.chat.read(project.id);
    assert.deepEqual(said(turns[0]), {
      kind: "routed",
      text: "Arrange a bouquet for Mom.",
      label: "From General",
    });
    const chat = await api.chat.read(general.id);
    assert.deepEqual(
      chat.turns.map((turn) => turn.text),
      ["Send flowers to Mom.", "Which flowers should I order?"],
    );
    const question = chat.turns[1];
    assert.equal(question.via.id, project.id);
    assert.equal(said(question).label, "Forwarded from Flower order");
    assert.equal(quoteOf(question).from, "chex");

    const launch = device();

    const post = async (sent) => {
      try {
        await api.chat.send(sent, sent.text, sent.key, sent.media, sent.replyTo.id);
      } catch (error) {
        assert.equal(error.cause?.message, "fetch failed");

        return { why: error.message, again: true };
      }
    };

    const { id, session } = general;
    const outbox = launch(post);
    await outbox.send(id, { id, session, text: "Tulips", media: [], replyTo: quoteOf(question) });
    const [failed] = outbox.read(id);
    assert.ok(failed.failed.again);
    assert.equal(loseResponse, false);

    const restored = launch();

    restored.reconcile(id, chat, false);
    const [unconfirmed] = restored.read(id);
    assert.equal(unconfirmed.key, failed.key);
    assert.equal(unconfirmed.replyTo.id, question.id);
    assert.equal(unconfirmed.failed.again, undefined);
    await restored.retry(id, unconfirmed);

    // WHY: An app resuming after confirmation never sees the intermediate waiting receipt.
    let confirmed = await api.chat.read(id);

    while (confirmed.waiting.length || confirmed.turns.at(-1).text !== "Ordered a dozen tulips.") {
      // oxlint-disable-next-line no-await-in-loop -- each long poll needs the version returned by the previous one
      confirmed = await api.chat.read(id, confirmed.version, t.signal);
    }

    restored.reconcile(id, confirmed);
    assert.deepEqual(launch().read(id), []);
    const visible = linesOf(confirmed, channels, restored.read(id));
    assert.deepEqual(
      visible
        .filter((line) => line.text === "Tulips" || line.sent?.text === "Tulips")
        .map((line) => line.kind),
      ["said"],
    );
    assert.equal(confirmed.turns[2].replyTo.id, question.id);
    const earlier = await api.chat.earlier(id, confirmed.turns.at(-1).id);
    assert.deepEqual(earlier.turns, confirmed.turns.slice(0, -1));
    assert.equal(earlier.before, undefined);

    await api.chat.send(general, failed.text, failed.key, [], question.id);
    const retried = await api.chat.read(id);
    assert.equal(retried.turns.filter((turn) => turn.text === "Tulips").length, 1);
  },
);

test(
  "stop, fresh starts and dismissal preserve one task's conversation",
  { timeout: 20_000 },
  async (t) => {
    const worker = await startLocalChex();
    t.after(worker.close);
    const api = createChex(createClient({ url: worker.url, token: worker.token, fetch }));
    const task = await api.work.create("Provide three options.", "initial", worker.project.id);
    const duplicate = await api.work.create("Provide three options.", "initial", worker.project.id);
    assert.equal(duplicate.id, task.id);
    assert.equal(duplicate.sessionId, task.sessionId);
    const target = { id: task.id, session: task.sessionId };

    const read = async (n) => {
      let chat = await api.chat.read(task.id);

      while (chat.turns.length < n || chat.waiting.length) {
        // oxlint-disable-next-line no-await-in-loop -- each long poll needs the version returned by the previous one
        chat = await api.chat.read(task.id, chat.version, t.signal);
      }

      return chat;
    };

    const before = await read(2);
    assert.equal(before.turns.filter((turn) => turn.text === "Provide three options.").length, 1);
    await api.chat.stop(target);
    await api.chat.fresh(target, "empty");
    const after = await api.chat.read(task.id);
    assert.deepEqual(after.turns, before.turns);

    await api.chat.fresh(target, "first", "Choose for me.");
    await api.chat.fresh(target, "first", "Choose for me.");
    const retried = await read(4);
    assert.equal(retried.session, target.session);
    assert.equal(retried.turns.filter((turn) => turn.text === "Choose for me.").length, 1);
    assert.equal(retried.turns[2].key, "app:new:first");

    await api.work.dismissTask(task.id);
    await assert.rejects(api.chat.send(target, "Do not send.", "ignored"));
    await api.work.setDone(task.id, false);
    await api.chat.send(target, "One more.", "awake");
    const reopened = await read(6);
    assert.equal(reopened.turns[4].text, "One more.");

    await api.channels.close(worker.project.id);
    await assert.rejects(api.chat.send(worker.project, "Do not send.", "ignored"));
    await api.channels.reopen(worker.project.id);
    await api.chat.send(worker.project, "One more.", "awake");
    const general = await api.chat.read(worker.general.id);
    assert.equal(
      general.turns.some((turn) => turn.text === "Choose for me." || turn.text === "One more."),
      false,
    );
  },
);
