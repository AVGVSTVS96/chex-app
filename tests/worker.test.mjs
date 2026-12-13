import assert from "node:assert/strict";
import test from "node:test";

import { startLocalChex } from "../scripts/duo-local.mjs";
import { createChex } from "../src/chex/api.ts";
import { createClient } from "../src/chex/client.ts";
import { quoteOf, said } from "../src/live/chat.ts";
import { linesOf } from "../src/live/general.ts";
import { createOutbox } from "../src/live/outbox.ts";
import { selectionOf } from "../src/live/sidebar.ts";

test(
  "a project forwards its question to General and a confirmed reply survives a lost acknowledgement",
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

    const outbox = createOutbox(async (sent) => {
      try {
        await api.chat.send(sent, sent.text, sent.key, sent.media, sent.replyTo.id);
      } catch (error) {
        assert.equal(error.cause?.message, "fetch failed");

        return { why: error.message, again: true };
      }
    });

    const { id, session } = general;
    await outbox.send(id, { id, session, text: "Tulips", media: [], replyTo: quoteOf(question) });
    const [failed] = outbox.read(id);
    assert.ok(failed.failed.again);
    assert.equal(loseResponse, false);

    // WHY: An app resuming after confirmation never sees the intermediate waiting receipt.
    let confirmed = await api.chat.read(id);

    while (confirmed.waiting.length || confirmed.turns.at(-1).text !== "Ordered a dozen tulips.") {
      // oxlint-disable-next-line no-await-in-loop -- each long poll needs the version returned by the previous one
      confirmed = await api.chat.read(id, confirmed.version, t.signal);
    }

    outbox.reconcile(id, confirmed);
    const visible = linesOf(confirmed, channels, outbox.read(id));
    assert.deepEqual(
      visible
        .filter((line) => line.text === "Tulips" || line.sent?.text === "Tulips")
        .map((line) => line.kind),
      ["said"],
    );
    assert.equal(confirmed.turns[2].replyTo.id, question.id);

    await api.chat.send(general, failed.text, failed.key, [], question.id);
    const retried = await api.chat.read(id);
    assert.equal(retried.turns.filter((turn) => turn.text === "Tulips").length, 1);
  },
);
