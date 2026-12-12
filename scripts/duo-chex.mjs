import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createSecureServer } from "node:http2";

const {
  DUO_CHEX_PORT,
  DUO_CHEX_ANSWERS,
  DUO_CHEX_REPLAY,
  DUO_CHEX_ALSO,
  DUO_CHEX_DOWN,
  DUO_CHEX_TLS,
} = process.env;

const { EXPO_PUBLIC_CHEX_URL, EXPO_PUBLIC_CHEX_TOKEN } = process.env;

const SAYS_WHAT_IT_REACHED = /^\/asks\/[^/?]+\/(?:answer|note|dismiss)(?:\?|$)/u;
const REACHED_NOTHING = JSON.stringify({ thread: "", topic: "", settled: 0, missed: 0 });

const answers = existsSync(DUO_CHEX_ANSWERS)
  ? JSON.parse(readFileSync(DUO_CHEX_ANSWERS, "utf-8"))
  : {};

const readJsonMap = (file) =>
  Object.fromEntries(
    Object.entries(file && existsSync(file) ? JSON.parse(readFileSync(file, "utf-8")) : {}).map(
      ([path, answer]) => [path, JSON.stringify(answer)],
    ),
  );

let ownAnswers = readJsonMap(DUO_CHEX_ALSO);
let channels = readJsonMap(new URL("duo-channels.json", import.meta.url));

const standInJpeg = {
  type: "image/jpeg",
  body: readFileSync(new URL("duo-media.jpg", import.meta.url)),
};

const media = new Map();
const MEDIA = /^\/media(?:\/(?<id>[^/?]+))?(?:\?|$)/u;

const CHEX_MEDIA_TYPES = [
  "image/jpeg",
  "image/png",
  "image/heic",
  "image/gif",
  "image/webp",
  "image/tiff",
  "image/avif",
  "video/mp4",
  "video/quicktime",
];

const KEPT_AS_SENT = new Set(["image/jpeg", "image/png"]);
const SENDS_MEDIA = /^\/(?:calls|tasks|channels)\/[^/?]+\/(?:media|chat)(?:\?|$)/u;
const CHANNELS = /^\/channels(?:\/|$)/u;

const bodyOf = async (request) => {
  const chunks = [];

  for await (const chunk of request) {
    chunks.push(chunk);
  }

  return Buffer.concat(chunks);
};

const mediaIdsNamed = (body) => {
  try {
    const { media: ids } = JSON.parse(body.toString());

    return ids === undefined ? [] : [ids].flat();
  } catch {
    return [];
  }
};

const tls = {
  key: readFileSync(`${DUO_CHEX_TLS}/key.pem`),
  cert: readFileSync(`${DUO_CHEX_TLS}/cert.pem`),
  allowHTTP1: true,
};

const keepMedia = async (request, response) => {
  const body = await bodyOf(request);
  const type = request.headers["content-type"] ?? "";

  if (!CHEX_MEDIA_TYPES.includes(type)) {
    response
      .writeHead(415)
      .end(`chex takes ${CHEX_MEDIA_TYPES.join(", ")}, not ${type === "" ? "no type" : type}`);

    return;
  }

  const kind = type.startsWith("video/") ? "video" : "photo";
  const id = `duo-${media.size + 1}`;
  media.set(id, KEPT_AS_SENT.has(type) ? { type, body } : standInJpeg);
  response.writeHead(201, { "content-type": "application/json" }).end(JSON.stringify({ id, kind }));
};

const giveMedia = async (request, id, response) => {
  const kept = media.get(decodeURIComponent(id));

  if (kept || DUO_CHEX_REPLAY) {
    const { type, body } = kept ?? standInJpeg;
    response.writeHead(200, { "content-type": type }).end(body);

    return;
  }

  try {
    const upstream = await fetch(EXPO_PUBLIC_CHEX_URL + request.url, {
      headers: { authorization: `Bearer ${EXPO_PUBLIC_CHEX_TOKEN}` },
    });

    response.writeHead(upstream.status, {
      "content-type": upstream.headers.get("content-type") ?? "application/octet-stream",
    });
    response.end(Buffer.from(await upstream.arrayBuffer()));
  } catch {
    response.writeHead(502).end();
  }
};

const checkMediaNamed = async (request, response) => {
  const neverGivenOut = mediaIdsNamed(await bodyOf(request)).filter((id) => !media.has(id));

  if (neverGivenOut.length) {
    response.writeHead(400).end(`no media ${neverGivenOut.join(", ")}`);
  } else {
    response.writeHead(204).end();
  }
};

let settingsHere;

const giveSettingsHere = (response) => {
  response.writeHead(200, { "content-type": "application/json" }).end(settingsHere);
};

const keepSettingsHere = async (request, response) => {
  const now = JSON.parse(
    settingsHere ??
      ownAnswers["/settings"] ??
      answers["/settings"] ??
      '{"settings":{},"personalities":[],"paces":[]}',
  );

  const body = await bodyOf(request);
  const change = JSON.parse(body.toString());
  const { words, ...settings } = { ...now.settings, ...change };
  settingsHere = JSON.stringify({
    ...now,
    settings: words?.trim() ? { ...settings, words } : settings,
  });
  giveSettingsHere(response);
};

const dropWrite = (request, response) => {
  request.resume();

  if (SAYS_WHAT_IT_REACHED.test(request.url ?? "")) {
    response.writeHead(200, { "content-type": "application/json" }).end(REACHED_NOTHING);
  } else {
    response.writeHead(204).end();
  }
};

const replay = (url, response, from = answers, key = url.pathname) => {
  const waitsForChange = url.searchParams.has("after");

  if (waitsForChange) {
    return;
  }

  const kept = ownAnswers[key] ?? from[key];

  if (kept === undefined) {
    response.writeHead(404).end();
  } else {
    response.writeHead(200, { "content-type": "application/json" }).end(kept);
  }
};

const forward = async (request, url, response) => {
  try {
    const upstream = await fetch(EXPO_PUBLIC_CHEX_URL + request.url, {
      headers: { authorization: `Bearer ${EXPO_PUBLIC_CHEX_TOKEN}` },
    });

    const body = Buffer.from(await upstream.arrayBuffer());
    response.writeHead(upstream.status, {
      "content-type": upstream.headers.get("content-type") ?? "application/json",
    });
    response.end(body);

    if (upstream.ok && !url.searchParams.has("after")) {
      answers[url.pathname] = body.toString();
      writeFileSync(DUO_CHEX_ANSWERS, JSON.stringify(answers));
    }
  } catch {
    response.writeHead(502).end();
  }
};

const retryChat = () => {
  if (!ownAnswers.retry) {
    return;
  }

  const { path, text, reply } = JSON.parse(ownAnswers.retry);
  const chat = JSON.parse(ownAnswers[path]);
  let delivered = Promise.withResolvers();
  let failedKey;

  const read = async (url, response) => {
    const after = url.searchParams.get("after");

    if (after === null) {
      // WHY: Each pose launches the app afresh against the same stand-in.
      failedKey = undefined;
      delivered = Promise.withResolvers();
      replay(url, response);
    } else if (after === String(chat.version)) {
      await delivered.promise;

      if (!response.destroyed) {
        response.writeHead(200, { "content-type": "application/json" }).end(
          JSON.stringify({
            ...chat,
            version: chat.version + 1,
            total: chat.total + 2,
            turns: [...chat.turns, { from: "me", text }, { from: "chex", text: reply }],
          }),
        );
      }
    }
  };

  const send = async (request, response) => {
    const body = await jsonBodyOf(request);

    if (body.text !== text || !body.key || (failedKey && failedKey !== body.key)) {
      response.writeHead(400).end("Expected the same message and key");
    } else if (failedKey === undefined) {
      failedKey = body.key;
      response.writeHead(503).end();
    } else {
      response.writeHead(204).end();
      delivered.resolve();
    }
  };

  return { path, read, send };
};

let retry = retryChat();

const read = async (request, response) => {
  const url = new URL(request.url, "http://chex");

  if (retry?.path === url.pathname) {
    await retry.read(url, response);

    return;
  }

  if (CHANNELS.test(url.pathname)) {
    const archived = url.searchParams.get("include") === "archived" ? "?include=archived" : "";
    replay(url, response, channels, url.pathname + archived);

    return;
  }

  if (DUO_CHEX_REPLAY) {
    replay(url, response);

    return;
  }

  await forward(request, url, response);
};

const PEEK_POLL_MS = 25_000;
const PEEK_CMD_MS = 20_000;

let peekSeq = 0;
let lastBoot = "";
let peekWaiter;
let queuedCmd;
let pendingCmd;
let pendingReload;

const finishPending = (entry, status, payload) => {
  if (!entry) {
    return;
  }

  clearTimeout(entry.timer);

  if (!entry.response.writableEnded) {
    entry.response
      .writeHead(status, { "content-type": "application/json" })
      .end(JSON.stringify(payload));
  }
};

const jsonBodyOf = async (request) => {
  const body = await bodyOf(request);
  const raw = body.toString();

  return raw ? JSON.parse(raw) : {};
};

const clearPeekWaiter = () => {
  if (!peekWaiter) {
    return;
  }

  clearTimeout(peekWaiter.timer);

  if (!peekWaiter.response.writableEnded) {
    peekWaiter.response.writeHead(204).end();
  }

  peekWaiter = undefined;
};

const clearPendingPeek = () => {
  finishPending(pendingCmd, 409, { error: "superseded" });
  pendingCmd = undefined;
  finishPending(pendingReload, 409, { error: "superseded" });
  pendingReload = undefined;
  finishPending(queuedCmd, 409, { error: "superseded" });
  queuedCmd = undefined;
};

const dispatchPeek = (waiter, cmd, clientResponse, timeoutMs) => {
  clearTimeout(waiter.timer);

  const timer = setTimeout(() => {
    if (cmd.action === "reload" && pendingReload?.id === cmd.id) {
      finishPending(pendingReload, 504, { error: "reload timed out" });
      pendingReload = undefined;
    } else if (pendingCmd?.id === cmd.id) {
      finishPending(pendingCmd, 504, { error: "peek timed out" });
      pendingCmd = undefined;
    }
  }, timeoutMs);

  if (cmd.action === "reload") {
    pendingReload = { id: cmd.id, fromBoot: waiter.boot, response: clientResponse, timer };
  } else {
    pendingCmd = { id: cmd.id, response: clientResponse, timer };
  }

  waiter.response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(cmd));
};

const peekNext = (url, response) => {
  const boot = url.searchParams.get("boot") ?? "";

  if (pendingReload && boot && boot !== pendingReload.fromBoot) {
    finishPending(pendingReload, 200, { ok: true, boot });
    pendingReload = undefined;
  }

  lastBoot = boot;
  clearPeekWaiter();

  if (queuedCmd) {
    const next = queuedCmd;
    queuedCmd = undefined;
    clearTimeout(next.timer);
    dispatchPeek({ response, boot, timer: undefined }, next.cmd, next.response, next.timeoutMs);

    return;
  }

  const timer = setTimeout(() => {
    if (peekWaiter?.response === response) {
      peekWaiter = undefined;
      response.writeHead(204).end();
    }
  }, PEEK_POLL_MS);

  peekWaiter = { response, boot, timer };
  response.on("close", () => {
    if (peekWaiter?.response === response) {
      clearTimeout(peekWaiter.timer);
      peekWaiter = undefined;
    }
  });
};

const buildPeekCmd = (spec) => {
  peekSeq += 1;
  const cmd = { id: String(peekSeq), action: spec.action === "reload" ? "reload" : "go" };

  if (spec.url !== undefined) {
    cmd.url = String(spec.url);
  }

  if (spec.remount !== undefined) {
    cmd.remount = Boolean(spec.remount);
  }

  if (Number.isFinite(spec.settleMs)) {
    cmd.settleMs = spec.settleMs;
  }

  return cmd;
};

const peekEnqueue = async (request, response) => {
  const spec = await jsonBodyOf(request);
  const timeoutMs = Number.isFinite(spec.timeoutMs) ? spec.timeoutMs : PEEK_CMD_MS;
  const cmd = buildPeekCmd(spec);
  clearPendingPeek();

  if (peekWaiter) {
    const waiter = peekWaiter;
    peekWaiter = undefined;
    dispatchPeek(waiter, cmd, response, timeoutMs);

    return;
  }

  const timer = setTimeout(() => {
    if (queuedCmd?.cmd.id === cmd.id) {
      finishPending(queuedCmd, 504, { error: "app not connected" });
      queuedCmd = undefined;
    }
  }, timeoutMs);

  queuedCmd = { cmd, response, timeoutMs, timer };
};

const peekReady = async (request, response) => {
  const { id, settled } = await jsonBodyOf(request);

  if (pendingCmd?.id === id) {
    if (settled === true) {
      finishPending(pendingCmd, 200, { ok: true });
    } else {
      finishPending(pendingCmd, 504, { error: "screen did not settle" });
    }

    pendingCmd = undefined;
  }

  response.writeHead(204).end();
};

const peekReset = async (request, response) => {
  const spec = await jsonBodyOf(request);
  settingsHere = undefined;
  media.clear();

  if ("also" in spec) {
    ownAnswers = readJsonMap(spec.also);
  }

  retry = retryChat();

  const channelFile =
    spec.channels && spec.channels !== ""
      ? spec.channels
      : new URL("duo-channels.json", import.meta.url);

  channels = readJsonMap(channelFile);
  response.writeHead(204).end();
};

const handlePeek = async (request, url, response) => {
  const key = `${request.method} ${url.pathname}`;

  if (key === "GET /__peek/ping") {
    response
      .writeHead(200, { "content-type": "application/json" })
      .end(JSON.stringify({ connected: peekWaiter !== undefined, boot: lastBoot }));
  } else if (key === "GET /__peek/next") {
    peekNext(url, response);
  } else if (key === "POST /__peek/cmd") {
    await peekEnqueue(request, response);
  } else if (key === "POST /__peek/ready") {
    await peekReady(request, response);
  } else if (key === "POST /__peek/reset") {
    await peekReset(request, response);
  } else {
    response.writeHead(404).end();
  }
};

const routeRequest = async (request, response) => {
  if ((request.url ?? "").startsWith("/__peek/")) {
    await handlePeek(request, new URL(request.url, "http://chex"), response);

    return;
  }

  if (request.method === "POST" && retry?.path === request.url) {
    await retry.send(request, response);

    return;
  }

  await respond(request, response);
};

const respond = async (request, response) => {
  const mediaPath = MEDIA.exec(request.url ?? "")?.groups;

  if (mediaPath && request.method === "POST" && !mediaPath.id) {
    await keepMedia(request, response);

    return;
  }

  if (mediaPath?.id && request.method === "GET") {
    await giveMedia(request, mediaPath.id, response);

    return;
  }

  if (request.method === "POST" && SENDS_MEDIA.test(request.url ?? "")) {
    await checkMediaNamed(request, response);

    return;
  }

  if (request.url === "/settings" && request.method === "PUT") {
    await keepSettingsHere(request, response);

    return;
  }

  if (request.url === "/settings" && settingsHere) {
    giveSettingsHere(response);

    return;
  }

  if (request.method !== "GET") {
    dropWrite(request, response);

    return;
  }

  if (DUO_CHEX_DOWN && existsSync(DUO_CHEX_DOWN)) {
    request.socket.destroy();

    return;
  }

  await read(request, response);
};

createSecureServer(tls, (request, response) => {
  void routeRequest(request, response);
}).listen(Number(DUO_CHEX_PORT), "127.0.0.1");
