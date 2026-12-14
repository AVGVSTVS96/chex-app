import assert from "node:assert/strict";
import test from "node:test";

import { startLocalChex } from "../scripts/duo-local.mjs";
import { createChex } from "../src/chex/api.ts";
import { createClient, RefusedError } from "../src/chex/client.ts";
import { quoteOf, said } from "../src/live/chat.ts";
import { createComposerStorage } from "../src/live/composer-storage.ts";
import { linesOf } from "../src/live/general.ts";
import { prepend, withLatest } from "../src/live/history.ts";
import { createOutbox, receiptKey } from "../src/live/outbox.ts";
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
    await api.chat.fresh(writeTarget(task, await api.chat.read(task.id)), "empty");
    const after = await api.chat.read(task.id);
    assert.deepEqual(after.turns, before.turns);

    await api.chat.fresh(writeTarget(task, after), "first", "Choose for me.");
    await api.chat.fresh(writeTarget(task, after), "first", "Choose for me.");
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

test(
  "a delayed first reset and restored reset both yield to newer work in the same run",
  { timeout: 20_000 },
  async (t) => {
    const worker = await startLocalChex();
    t.after(worker.close);
    const { url, token, general } = worker;
    const { id } = general;
    const api = createChex(createClient({ url, token, fetch }));
    const initial = await api.chat.read(id);
    const target = writeTarget(general, initial);
    const launch = device();
    await launch(async () => ({ why: "Offline", again: true })).send(id, {
      ...target,
      text: "Delayed reset",
      media: [],
      fresh: true,
    });
    const wait = Promise.withResolvers();
    const arrived = Promise.withResolvers();

    const slow = createChex(
      createClient({
        url,
        token,
        fetch: async (href, { signal: _signal, ...rest }) => {
          arrived.resolve();
          await wait.promise;

          return await fetch(href, rest);
        },
      }),
    );

    const sending = launch(async (sent, signal) => {
      await assert.rejects(slow.chat.fresh(sent, sent.key, sent.text, signal), stale);
    });

    sending.reconcile(id, initial, true, new Set());
    const [reset] = sending.read(id);
    assert.ok(reset.failed.again);
    const delayed = sending.retry(id, reset);
    const bare = assert.rejects(slow.chat.fresh(target, "initial-bare"), stale);
    await arrived.promise;
    await api.chat.send(target, "Ask which branch to use", "another-device");
    let changed = await api.chat.read(id);

    while (!changed.turns.some((turn) => turn.ask?.state === "open")) {
      // oxlint-disable-next-line no-await-in-loop -- the next watch uses the last version
      changed = await api.chat.read(id, changed.version, t.signal);
    }

    assert.equal(changed.run, initial.run);
    assert.ok(changed.work > initial.work);
    const control = launch();
    control.reconcile(id, changed, true, new Set());
    assert.equal(control.read(id)[0].failed.again, false);
    wait.resolve();
    await Promise.all([bare, delayed]);
    const after = await api.chat.read(id);
    assert.equal(after.run, initial.run);
    assert.deepEqual(after.turns, changed.turns);
    assert.deepEqual(
      await api.chat.receipts(target, [`app:new:${reset.key}`, "app:new:initial-bare"]),
      new Set(),
    );
    const current = writeTarget(general, after);
    await api.chat.fresh(current, "accepted");
    await api.chat.fresh(current, "accepted");
    const done = await api.chat.read(id);
    assert.equal(done.run, after.run + 1);
    assert.deepEqual(
      await api.chat.receipts(target, ["app:new:accepted"]),
      new Set(["app:new:accepted"]),
    );
  },
);

test(
  "recovery checks a lost acknowledgement outside loaded pages before allowing retry",
  { timeout: 30_000 },
  async (t) => {
    const worker = await startLocalChex();
    t.after(worker.close);
    const { url, token, general, project } = worker;
    const api = createChex(createClient({ url, token, fetch }));
    const { id } = general;
    const target = writeTarget(general, await api.chat.read(id));
    const launch = device();

    const box = launch(async (sent) => {
      await api.chat.send(sent, sent.text, sent.key);

      return { why: "Lost response", again: true };
    });

    await box.send(id, { ...target, text: "First report", media: [] });
    const [sent] = box.read(id);

    for (let i = 0; i < 215; i += 1) {
      // oxlint-disable-next-line no-await-in-loop -- preserve the order of the simulated conversation
      await api.chat.send(target, `newer ${i}`, `newer-${i}`);
    }

    let latest = await api.chat.read(id);

    while (latest.waiting.length || latest.turns.at(-1)?.text !== "Got it.") {
      // oxlint-disable-next-line no-await-in-loop -- wait for the scripted machine to finish
      latest = await api.chat.read(id, latest.version, t.signal);
    }

    assert.equal(latest.total, 434);
    const key = receiptKey(sent);
    assert.equal(
      latest.turns.some((turn) => turn.key === key),
      false,
    );
    const restored = launch();
    restored.reconcile(id, latest, true, null);
    assert.equal(restored.read(id)[0].failed.again, undefined);

    const accepted = await api.chat.receipts(target, [
      key,
      "app:missing",
      `app:answer:${sent.key}`,
    ]);

    assert.deepEqual(accepted, new Set([key]));
    assert.deepEqual(await api.chat.receipts(project, [key]), new Set());
    restored.reconcile(id, latest, true, accepted);
    assert.deepEqual(launch().read(id), []);
    await api.chat.send(target, sent.text, sent.key);
    let full = await api.chat.read(id);

    while (full.before) {
      // oxlint-disable-next-line no-await-in-loop -- every response supplies the next cursor
      full = prepend(full, await api.chat.earlier(id, full.before));
    }

    assert.equal(full.turns.filter((turn) => turn.key === key).length, 1);
    assert.equal(full.total, latest.total);
  },
);
