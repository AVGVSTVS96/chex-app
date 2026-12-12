import assert from "node:assert/strict";
import test from "node:test";

import * as z from "zod";

import { createChex } from "../src/chex/api";
import { RefusedError, createClient } from "../src/chex/client";
import { AgentActivity } from "../src/live/agents";
import { AskId } from "../src/live/asks";
import { CallId, CallList, CallRecord, timeline } from "../src/live/calls";
import { ChannelId, generalOf, hasTasks, sidebarChannelsOf } from "../src/live/channels";
import { resourceOf } from "../src/live/drawer";
import { MediaId } from "../src/live/media";
import { Talk } from "../src/live/talk";
import { TaskId } from "../src/live/tasks";
import { follow } from "../src/live/watch";
import type { Following } from "../src/live/watch";
import { WorkId } from "../src/live/work";
import { nth } from "./nth";

const chexUrl = "https://chex.example:8790";

const Json = z.json();

type Json = z.infer<typeof Json>;

type Fetch = typeof globalThis.fetch;

const chexAt = (fetch: Fetch, token?: string, at = chexUrl) =>
  createChex(createClient({ url: at, token, fetch }));

const urlOf = (input: RequestInfo | URL) => (input instanceof Request ? input.url : String(input));

const answering = (body: Json, seen?: { url: string; init: RequestInit | undefined }[]) =>
  chexAt(async (input, init) => {
    seen?.push({ url: urlOf(input), init });

    return body === null ? new Response(null, { status: 204 }) : Response.json(body);
  });

const sentText = (init?: RequestInit) => z.string().parse(init?.body);
const sentJson = (init?: RequestInit) => Json.parse(JSON.parse(sentText(init)));
const sentTextIfAny = (init?: RequestInit) => z.string().nullish().parse(init?.body) ?? "";

const answerWith = async (response: Response) =>
  await chexAt(async () => response).asks.answer(AskId.parse("a"), "Yes");

const live = CallId.parse("live_1");
const thread = TaskId.parse("telegram:-100:908");
const summary = { id: "live_1", started: "2026-10-14T06:00:00.000Z", from: "app" };

test("a build without the chex address says how to set it and asks nothing", async () => {
  await Promise.all(
    [undefined, "", "   "].map(async (missing) => {
      const chex = createChex(
        createClient({
          url: missing,
          fetch: async () => assert.fail("a build without the chex address asks nothing"),
        }),
      );

      await assert.rejects(chex.calls.list(), /EXPO_PUBLIC_CHEX_URL/u);
      await assert.rejects(chex.session.create("offer"), /EXPO_PUBLIC_CHEX_URL/u);
    }),
  );
});

test("sends the offer and voice to chex and reads OpenAI’s session back", async () => {
  const seen: { url: string; init: RequestInit | undefined }[] = [];

  const chex = chexAt(
    async (input, init) => {
      seen.push({ url: urlOf(input), init });

      return Response.json(
        { session: { id: "live_1", model: "gpt-live-1" }, transport: { sdp: "answer" } },
        { status: 201 },
      );
    },
    undefined,
    `${chexUrl}//`,
  );

  assert.deepEqual(await chex.session.create("offer", "cedar"), { sdp: "answer", sessionId: live });
  assert.equal(nth(seen, 0).url, `${chexUrl}/session`);
  assert.equal(nth(seen, 0).init?.method, "POST");
  assert.deepEqual(sentJson(nth(seen, 0).init), {
    sdp: "offer",
    voice: "cedar",
    from: "app",
  });
});

test("a call started from a task or for your asks tells chex which", async () => {
  const seen: { url: string; init: RequestInit | undefined }[] = [];
  const chex = answering({ session: { id: "live_1" }, transport: { sdp: "answer" } }, seen);
  await chex.session.create("offer", "cedar", { task: thread });
  await chex.session.create("offer", "cedar", "asks");
  assert.deepEqual(
    seen.map(({ init }) => z.object({ about: z.string() }).parse(sentJson(init)).about),
    [thread, "asks"],
  );
});

test("ends a call, and marks when the phone takes its audio and gives it back", async () => {
  const seen: { url: string; init: RequestInit | undefined }[] = [];
  const chex = answering(null, seen);
  await chex.session.close(live);
  await chex.session.mark?.(live, "paused");
  assert.deepEqual(
    seen.map(({ url, init }) => [init?.method, url, sentJson(init)]),
    [
      ["DELETE", `${chexUrl}/session`, { sessionId: "live_1" }],
      ["POST", `${chexUrl}/calls/live_1/moments`, { kind: "paused" }],
    ],
  );
});

test("answers a question with one pick, or with several together", async () => {
  const seen: { url: string; init: RequestInit | undefined }[] = [];
  const chex = answering({ thread: "t", topic: "General", settled: 1, missed: 0 }, seen);
  await chex.asks.answer(AskId.parse("a"), "iikb");
  await chex.asks.answer(AskId.parse("a"), ["iikb", "brim"]);
  assert.deepEqual(
    seen.map(({ init }) => sentJson(init)),
    [{ label: "iikb" }, { labels: ["iikb", "brim"] }],
  );
});

test("shows chex’s and OpenAI’s errors as they are", async () => {
  const plain = chexAt(async () => new Response("Set OPENAI_API_KEY", { status: 503 }));
  await assert.rejects(plain.session.create("offer"), /Set OPENAI_API_KEY/u);

  const openai = chexAt(async () =>
    Response.json({ error: { message: "Invalid voice" } }, { status: 400 }),
  );

  await assert.rejects(openai.session.create("offer"), /^RefusedError: Invalid voice$/u);
});

test("an answer this app can’t read names where, instead of reaching the screen", async () => {
  await assert.rejects(
    answering({ session: {} }).session.create("offer"),
    /chex sent \/session in a shape this app can’t read \(session\.id\)/u,
  );
  await assert.rejects(answering({ version: 1, calls: [{ id: 3 }] }).calls.list(), /calls\.0/u);
});

test("chex turning a request down is a refusal in its own words; its own failure is not", async () => {
  await assert.rejects(
    answerWith(new Response("that question is already answered or settled", { status: 409 })),
    (error) =>
      error instanceof RefusedError &&
      error.status === 409 &&
      error.message === "That question is already answered or settled",
  );
  await assert.rejects(
    answerWith(new Response("hub is down", { status: 502 })),
    (error) =>
      !(error instanceof RefusedError) && error instanceof Error && error.message === "Hub is down",
  );
});

test("a thread chex has no steps for is refused as not there, so it isn't asked for again", async () => {
  const chex = chexAt(async () => new Response("no such task", { status: 404 }));
  await assert.rejects(
    chex.tasks.get(thread),
    (error) => error instanceof RefusedError && error.status === 404,
  );
});

test("an unreachable chex points at the connection", async () => {
  const chex = chexAt(async () => {
    throw new TypeError("Network request failed");
  });

  await assert.rejects(chex.session.create("offer"), /Check your connection/u);
  await assert.rejects(
    chex.activity.watch(undefined, new AbortController().signal),
    /Check your connection/u,
  );
});

test("what chex answers before its first call reads in this app", () => {
  const version = 1_795_407_911_295;
  assert.deepEqual(CallList.parse({ version, calls: [] }).calls, []);
  assert.equal(AgentActivity.parse({ version, call: null, tasks: [] }).call, null);

  const talk = Talk.parse({
    settings: {},
    personalities: [{ id: "default", label: "Default" }],
    paces: [{ id: "normal", label: "Normal" }],
  });

  assert.equal(talk.settings.voice, undefined);
});

const chexCall = {
  id: "sess_9f2c",
  started: "2026-11-22T17:04:10.000Z",
  from: "app",
  voice: "cedar",
  title: "Ship the server switch",
  why: "to ship the app",
  expires: "2026-11-22T18:04:10.000Z",
  session: "sess_b71e",
  usage: { seconds: 94, dollars: 0.21, context: 5120 },
  turns: [
    { who: "you", at: 1200, text: "Is the update server up?" },
    { who: "voice", at: 9800, text: "It's stopped, with old hex." },
  ],
  tasks: [
    { id: "task_1", state: "running", text: "Checking the update server", at: 2400 },
    { id: "task_1", state: "done", text: "Checked the update server", at: 9000 },
  ],
  moments: [
    { at: 9100, kind: "say", text: "It's stopped, with old hex.", checked: "systemctl status" },
    { at: 30_000, kind: "reconnected", text: "The connection dropped and came back" },
    { at: 41_000, kind: "photo", text: "A photo", media: "media_1" },
    { at: 52_000, kind: "muted", text: "Muted" },
  ],
};

const endedChexCall = {
  ...chexCall,
  ended: "2026-11-22T17:05:44.000Z",
  end: "you",
  summary: "The update server is stopped with old hex.",
};

test("a call as chex records one reads in this app, with what the app doesn't draw left out", () => {
  const going = CallRecord.parse({ ...chexCall, version: 7 });
  assert.equal(going.version, 7);
  assert.equal(going.ended, undefined);

  const ended = CallRecord.parse(endedChexCall);
  assert.equal(ended.end, "you");
  assert.equal(ended.version, undefined);

  assert.deepEqual(
    timeline(ended).map((moment) => moment.kind),
    ["turn", "task", "turn", "media", "mark"],
  );

  const listed = { ...endedChexCall, seconds: 94, tasks: 1, preview: "Is the update server up?" };
  assert.equal(nth(CallList.parse({ version: 8, calls: [listed] }).calls, 0).tasks, 1);
});

test("a call's long-poll asks again with each version and stops once chex sends it ended", async () => {
  const answers = [
    { ...chexCall, version: 7 },
    { ...chexCall, version: 8 },
    endedChexCall,
    endedChexCall,
  ];

  const asked: (number | undefined)[] = [];
  const heard: (string | undefined)[] = [];
  const chex = chexAt(async () => Response.json(answers[asked.length - 1]));

  await follow(
    async (after, signal) => {
      asked.push(after);

      return await chex.calls.get(CallId.parse(chexCall.id), after, signal);
    },
    (call) => {
      heard.push(call.ended);
    },
    () => assert.fail("chex answered every time"),
    { signal: new AbortController().signal, version: { current: undefined } },
  );

  assert.deepEqual(asked, [undefined, 7, 8]);
  assert.deepEqual(heard, [undefined, undefined, endedChexCall.ended]);
});

test("an answer that can't be reached is asked for again from the start, until the list closes", async () => {
  const closing = new AbortController();
  const version: Following["version"] = { current: undefined };
  const asked: (number | undefined)[] = [];
  let lost = 0;
  let heardAny = 0;

  await follow(
    async (after) => {
      asked.push(after);

      if (asked.length === 2) {
        throw new Error("Cannot reach chex.");
      }

      if (asked.length === 4) {
        closing.abort();
      }

      return { version: asked.length };
    },
    () => {
      heardAny += 1;
    },
    () => {
      lost += 1;
    },
    { signal: closing.signal, version, retry: 0 },
  );

  assert.deepEqual(asked, [undefined, 1, undefined, 3]);
  assert.deepEqual([heardAny, lost], [2, 1]);
});

test("every request carries the chex token when the app has one", async () => {
  const seen: (string | null)[] = [];

  const fetch: Fetch = async (_input, init) => {
    seen.push(new Headers(init?.headers).get("authorization"));

    return Response.json({ version: 1, call: null, tasks: [] });
  };

  const { signal } = new AbortController();
  await chexAt(fetch, "secret").session.close(live);
  await chexAt(fetch, "secret").activity.watch(undefined, signal);
  await chexAt(fetch).session.close(live);
  assert.deepEqual(seen, ["Bearer secret", "Bearer secret", null]);
});

test("lists are asked for, then waited on from the version they last saw", async () => {
  const seen: { url: string; init: RequestInit | undefined }[] = [];
  const { signal } = new AbortController();
  await answering({ version: 7, live: "live_2", calls: [] }, seen).calls.list();
  await answering({ version: 7, calls: [] }, seen).calls.list(7);
  await answering({ version: 8, turns: [], tasks: [], ...summary }, seen).calls.get(live, 8);
  await answering({ version: 7, call: "live_1", tasks: [] }, seen).activity.watch(7, signal);
  await answering({ version: 7, tasks: [] }, seen).tasks.list(7);
  await answering({ version: 3, needs: 1, working: 2 }, seen).tasks.counts(2);
  await answering({ version: 4, sends: true, total: 0, turns: [], waiting: [] }, seen).tasks.chat(
    thread,
    4,
  );
  await answering({ version: 5, asks: [], stuck: [], fresh: [], check: null }, seen).asks.list(5);
  assert.deepEqual(
    seen.map(({ url }) => url.slice(url.indexOf("/", 8))),
    [
      "/calls",
      "/calls?after=7",
      "/calls/live_1?after=8",
      "/activity?after=7",
      "/tasks?after=7",
      "/tasks/summary?after=2",
      "/tasks/telegram%3A-100%3A908/chat?after=4",
      "/asks?after=5",
    ],
  );
});

test("chex's channels are read where the App API keeps them, and General is the one of kind general", async () => {
  const seen: { url: string; init: RequestInit | undefined }[] = [];
  const general = ChannelId.parse("ch_1");
  const chat = { version: 4, sends: true, total: 0, turns: [], waiting: [] };

  const { channels } = await answering(
    {
      version: 7,
      channels: [
        {
          id: "ch_1",
          name: "General",
          kind: "general",
          session: "hs_1",
          status: null,
          archived: false,
          updatedAt: "2026-12-08T06:30:00.000Z",
          bindings: [
            { platform: "telegram", link: "https://t.me/c/1", primary: true, threadKey: "x" },
          ],
        },
      ],
    },
    seen,
  ).channels.list(7);

  await answering(chat, seen).chat.read(general, 4);
  assert.equal(generalOf(channels)?.session, "hs_1");
  assert.deepEqual(
    seen.map(({ url }) => url.slice(url.indexOf("/", 8))),
    ["/channels?after=7", "/channels/ch_1/chat?after=4"],
  );
});

test("channel writes carry the session shown, including replies routed by milestone ID", async () => {
  const seen: { url: string; init: RequestInit | undefined }[] = [];
  const chex = answering(null, seen);
  const channel = { id: ChannelId.parse("ch_2"), session: TaskId.parse("hs_2") };
  await chex.chat.send(channel, "Ship it", "app-1");
  await chex.chat.stop(channel);
  await chex.chat.answer(channel, "app-2", "ask_1", ["Warm"]);
  await chex.chat.send(channel, "Warm", "app-3", [], "7");
  await chex.chat.send(channel, "Review it", "app-4", [], "task:seeds");
  await chex.chat.dismiss(channel, "7");
  assert.deepEqual(
    seen.map(({ url, init }) =>
      `${init?.method} ${url.slice(url.indexOf("/", 8))} ${sentTextIfAny(init)}`.trim(),
    ),
    [
      'POST /channels/ch_2/chat {"text":"Ship it","key":"app-1","session":"hs_2"}',
      'POST /channels/ch_2/stop {"session":"hs_2"}',
      'POST /channels/ch_2/answer {"key":"app-2","askId":"ask_1","choices":["Warm"],"session":"hs_2"}',
      'POST /channels/ch_2/chat {"text":"Warm","key":"app-3","replyTo":"7","session":"hs_2"}',
      'POST /channels/ch_2/chat {"text":"Review it","key":"app-4","replyTo":"task:seeds","session":"hs_2"}',
      'POST /channels/ch_2/dismiss {"askId":"7","session":"hs_2"}',
    ],
  );
});

test("a channel is made, renamed, closed and reopened where chex keeps it, and closed ones are asked for", async () => {
  const seen: { url: string; init: RequestInit | undefined }[] = [];
  const channel = ChannelId.parse("ch_3");

  const made = {
    channel: {
      id: "ch_3",
      name: "Porch lamp",
      kind: "channel",
      session: "hs_3",
      status: null,
      archived: false,
      updatedAt: "2026-12-08T08:00:00.000Z",
      bindings: [],
    },
  };

  const chex = answering(made, seen);
  const { id } = await chex.channels.create({ name: "Porch lamp" });
  assert.equal(id, "ch_3");
  await chex.channels.rename(channel, "Porch");
  await chex.channels.reopen(channel);
  await answering(null, seen).channels.close(channel);
  await answering({ version: 2, channels: [] }, seen).channels.withArchived(2);
  assert.deepEqual(
    seen.map(({ url, init }) =>
      `${init?.method ?? "GET"} ${url.slice(url.indexOf("/", 8))} ${sentTextIfAny(init)}`.trim(),
    ),
    [
      'POST /channels {"name":"Porch lamp"}',
      'POST /channels/ch_3/rename {"name":"Porch"}',
      "POST /channels/ch_3/reopen",
      "POST /channels/ch_3/close",
      "GET /channels?include=archived&after=2",
    ],
  );
  assert.deepEqual(
    createChex(createClient({ url: chexUrl, token: "t", fetch })).channels.upload("up_1"),
    {
      uri: `${chexUrl}/uploads/up_1`,
      headers: { Authorization: "Bearer t" },
    },
  );
});

test("closing a list stops its waiting request as it is", async () => {
  const controller = new AbortController();

  const chex = chexAt(async (_input, init) => {
    const aborted = Promise.withResolvers<Response>();
    init?.signal?.addEventListener("abort", () => {
      aborted.reject(new DOMException("", "AbortError"));
    });

    return await aborted.promise;
  });

  const waiting = chex.calls.list(7, controller.signal);
  controller.abort();
  await assert.rejects(waiting, { name: "AbortError" });
});

test("each tap goes to chex where it belongs, by id", async () => {
  const seen: { url: string; init: RequestInit | undefined }[] = [];
  const chex = answering(null, seen);
  await chex.calls.remove(live);
  await chex.tasks.talk(thread);
  await chex.tasks.send(thread, "Ship it", "app-1");
  await chex.tasks.stop(thread);
  await chex.asks.undo(AskId.parse("check:music"));
  await chex.asks.act("t3-limit");
  await chex.asks.read("fresh-1");
  await chex.asks.talk();
  assert.deepEqual(
    seen.map(({ url, init }) =>
      `${init?.method} ${url.slice(url.indexOf("/", 8))} ${sentTextIfAny(init)}`.trim(),
    ),
    [
      "DELETE /calls/live_1",
      "POST /tasks/telegram%3A-100%3A908/talk",
      'POST /tasks/telegram%3A-100%3A908/chat {"text":"Ship it","key":"app-1"}',
      "POST /tasks/telegram%3A-100%3A908/stop",
      "POST /asks/check%3Amusic/undo",
      "POST /stuck/t3-limit/act",
      "POST /fresh/fresh-1/read",
      "POST /asks/talk",
    ],
  );
});

test("an answer, a note and a not needed each go to their ask and say what they reached", async () => {
  const seen: { url: string; init: RequestInit | undefined }[] = [];
  const reached = { thread: "telegram:-100:1", topic: "chex", settled: 2, missed: 1 };
  const chex = answering(reached, seen);
  const ask = AskId.parse("telegram:-100:1:7");
  assert.deepEqual(await chex.asks.answer(ask, "Deep"), reached);
  assert.deepEqual(await chex.asks.note(ask, "Only if it ships today"), reached);
  assert.deepEqual(await chex.asks.dismiss(ask), reached);
  assert.deepEqual(
    seen.map(({ url, init }) =>
      `${init?.method} ${url.slice(url.indexOf("/", 8))} ${sentTextIfAny(init)}`.trim(),
    ),
    [
      'POST /asks/telegram%3A-100%3A1%3A7/answer {"label":"Deep"}',
      'POST /asks/telegram%3A-100%3A1%3A7/note {"text":"Only if it ships today"}',
      "POST /asks/telegram%3A-100%3A1%3A7/dismiss",
    ],
  );
  await assert.rejects(answering(null).asks.note(ask, "x"), /asks\/.*note/u);
});

test("a photo goes to chex as its bytes, and to a call or a thread by the ids chex gave it", async () => {
  const seen: { url: string; init: RequestInit | undefined }[] = [];

  const chex = createChex(
    createClient({
      url: chexUrl,
      token: "secret",
      sendFile: async (to, file, { headers }) => {
        seen.push({ url: to, init: { headers, body: `file ${file.uri}` } });

        return { status: 201, text: JSON.stringify({ id: `m${seen.length}`, kind: "photo" }) };
      },
      fetch: async (input, init) => {
        seen.push({ url: urlOf(input), init });

        return new Response(null, { status: 204 });
      },
    }),
  );

  const photo = { uri: "file:///shot.jpg", kind: "photo" as const, type: "image/jpeg" };
  assert.deepEqual(await chex.media.upload(photo), { id: "m1", kind: "photo" });
  await chex.calls.media(live, [MediaId.parse("m2")]);
  await chex.tasks.send(thread, "", "app-2", [photo, photo]);
  assert.deepEqual(
    await Promise.all(
      seen.map(async ({ url, init }) => [
        url.slice(url.indexOf("/", 8)),
        new Headers(init?.headers).get("content-type"),
        init?.body,
      ]),
    ),
    [
      ["/media", "image/jpeg", "file file:///shot.jpg"],
      ["/calls/live_1/media", "application/json", '{"media":["m2"]}'],
      ["/media", "image/jpeg", "file file:///shot.jpg"],
      ["/media", "image/jpeg", "file file:///shot.jpg"],
      [
        "/tasks/telegram%3A-100%3A908/chat",
        "application/json",
        '{"text":"","key":"app-2","media":["m3","m4"]}',
      ],
    ],
  );
  assert.deepEqual(chex.media.image(MediaId.parse("m1")), {
    uri: `${chexUrl}/media/m1`,
    headers: { Authorization: "Bearer secret" },
  });
});

test("how chex talks is read from and saved to its settings, by what changed", async () => {
  const seen: { url: string; init: RequestInit | undefined }[] = [];

  const answer = {
    settings: { voice: "cedar", pace: "brisk" },
    personalities: [{ id: "default", label: "Default" }],
    paces: [{ id: "brisk", label: "Brisk" }],
  };

  const chex = answering(answer, seen);

  assert.deepEqual(await chex.talk.get(), answer);
  assert.deepEqual(await chex.talk.change({ personality: "friend", words: "" }), answer);
  assert.deepEqual(
    seen.map(({ url, init }) =>
      `${init?.method ?? "GET"} ${url.slice(url.indexOf("/", 8))} ${sentTextIfAny(init)}`.trim(),
    ),
    ["GET /settings", 'PUT /settings {"personality":"friend","words":""}'],
  );
});

const project = {
  id: "ch_project",
  name: "Garden",
  session: "hs_project",
  kind: "channel",
  archived: false,
  bindings: [],
  updatedAt: "2026-12-11T06:30:00Z",
};

const task = {
  id: "tk_trip",
  subject: "Plan a trip",
  channelId: "ch_project",
  sessionId: "hs_trip",
  workspace: null,
  status: "open",
  runState: "working",
  line: "Planning",
  doing: null,
  steps: [{ title: "Book flights", status: "in_progress" }],
  preview: null,
  createdAt: project.updatedAt,
  updatedAt: project.updatedAt,
  completedAt: null,
  dismissedAt: null,
  description: null,
};

test("a named channel with no workspace still belongs in Chat after the task split", async () => {
  const channel = { ...project, workspace: null };

  const { channels } = await answering({
    version: 2,
    channels: [channel, { ...project, id: "ch_closed", workspace: "closed", archived: true }],
  }).channels.list();

  assert.ok(hasTasks(channels));
  assert.deepEqual(sidebarChannelsOf(channels), [channel]);
  assert.deepEqual(await answering({ channel }).channels.create({ name: channel.name }), channel);

  const detail = await answering({
    version: 3,
    channel,
    workers: [],
    steps: [],
    files: [],
    tasks: [task],
  }).channels.get(ChannelId.parse(channel.id));

  assert.deepEqual(detail.channel, channel);
  const mirror = { id: task.id, kind: "ask", askId: "123" };

  const chat = await answering({
    version: 2,
    total: 1,
    sends: true,
    waiting: [],
    turns: [{ from: "chex", text: "Which airport?", task: mirror }],
  }).chat.read(detail.channel.id);

  assert.deepEqual(chat.turns[0]?.task, mirror);
});

test("New task determines the current protocol before writing and never falls back on a failed write", async () => {
  const legacy = { ...project, status: null };
  const current = { ...project, workspace: null };
  const posts: string[] = [];

  const create = async (channels: Json[], result: Response, channelId?: ChannelId) =>
    await chexAt(async (input, init) => {
      if (init?.method === "POST") {
        posts.push(`${new URL(urlOf(input)).pathname} ${sentText(init)}`);

        return result;
      }

      assert.equal(urlOf(input), `${chexUrl}/channels`);

      return Response.json({ version: 4, channels });
    }).createTask(task.subject, "k", channelId);

  assert.deepEqual(await create([legacy], Response.json({ channel: legacy })), legacy);
  assert.deepEqual(await create([current], Response.json({ task })), task);
  const id = ChannelId.parse(current.id);
  assert.deepEqual(await create([current], Response.json({ task }), id), task);
  await assert.rejects(create([legacy], new Response(), id), /unavailable/u);
  await assert.rejects(
    create([{ ...current, archived: true }], new Response(), id),
    /unavailable/u,
  );
  await assert.rejects(
    create([{ ...current, kind: "general" }], new Response(), id),
    /unavailable/u,
  );
  await assert.rejects(
    create([{ ...current, id: "ch_other" }], new Response(), id),
    /unavailable/u,
  );
  await assert.rejects(create([current], new Response("gone", { status: 404 })), RefusedError);
  await assert.rejects(create([], new Response()), /determine/u);
  assert.deepEqual(posts, [
    '/channels {"prompt":"Plan a trip","key":"k"}',
    '/v2/tasks {"subject":"Plan a trip","key":"k"}',
    '/v2/tasks {"subject":"Plan a trip","key":"k","channelId":"ch_project"}',
    '/v2/tasks {"subject":"Plan a trip","key":"k"}',
  ]);
});

test("a task keeps its identity across sessions and all its actions use task routes", async () => {
  const seen: { url: string; init: RequestInit | undefined }[] = [];
  const { tasks } = await answering({ version: 7, tasks: [task] }, seen).work.list(4);
  const { id } = nth(tasks, 0);
  assert.equal(ChannelId.safeParse(id).success, false);
  assert.equal(WorkId.safeParse(task.sessionId).success, false);

  const attachment = "/sessions/hs_trip/attachments/photo%2F1%20copy";

  const detail = await answering(
    {
      version: 9,
      task: { ...task, sessionId: "hs_next" },
      updates: [],
      resources: [
        {
          id: "attachment:photo/1 copy",
          source: "attachment",
          url: attachment,
          title: "Map.png",
          kind: "image/png",
          subtitle: null,
          at: task.createdAt,
        },
      ],
      asks: [],
      workers: [],
      activity: [],
    },
    seen,
  ).work.get(id, 7);

  assert.equal(detail.task.sessionId, "hs_next");
  const { target } = resourceOf(nth(detail.resources, 0));
  assert.ok(target && "attachment" in target);
  assert.deepEqual(chexAt(fetch, "t").work.attachment(target.attachment), {
    uri: `${chexUrl}${attachment}`,
    headers: { Authorization: "Bearer t" },
  });
  const { work } = answering({ task }, seen);
  await work.start(id);
  await work.setDone(id, true);
  await work.setDone(id, false);
  await work.dismissTask(id);
  await answering({ version: 1, turns: [], sends: true, total: 0, waiting: [] }, seen).chat.read(
    id,
    0,
  );
  const { chat } = answering(null, seen);
  const conversation = { id, session: detail.task.sessionId };
  await chat.send(conversation, "Yes", "k", [], "1");
  await chat.answer(conversation, "a", "2", ["Sure"]);
  await chat.dismiss(conversation, "3");
  await chat.stop(conversation);
  assert.deepEqual(
    seen.map(({ url, init }) =>
      `${init?.method} ${url.slice(chexUrl.length)} ${sentTextIfAny(init)}`.trim(),
    ),
    [
      "GET /v2/tasks?after=4",
      "GET /v2/tasks/tk_trip?after=7",
      "POST /v2/tasks/tk_trip/start",
      'PATCH /v2/tasks/tk_trip {"status":"completed"}',
      'PATCH /v2/tasks/tk_trip {"status":"open"}',
      'PATCH /v2/tasks/tk_trip {"status":"dismissed"}',
      "GET /v2/tasks/tk_trip/chat?after=0",
      'POST /v2/tasks/tk_trip/chat {"text":"Yes","key":"k","replyTo":"1","session":"hs_next"}',
      'POST /v2/tasks/tk_trip/answer {"key":"a","askId":"2","choices":["Sure"],"session":"hs_next"}',
      'POST /v2/tasks/tk_trip/dismiss {"askId":"3","session":"hs_next"}',
      'POST /v2/tasks/tk_trip/stop {"session":"hs_next"}',
    ],
  );
});

test("calls without the retired task board still list and open, and /activity stops polling", async () => {
  const listed = await answering({
    version: 2,
    calls: [{ ...summary, seconds: 10, preview: "Hello" }],
  }).calls.list();

  const record = await answering({ ...summary, turns: [], moments: [] }).calls.get(live);
  const noBoard = chexAt(async () => new Response(null, { status: 404 }));
  const board = await noBoard.activity.watch(undefined, new AbortController().signal);
  assert.equal(listed.calls[0]?.tasks, 0);
  assert.deepEqual(record.tasks, []);
  assert.equal(board.version, undefined);
});
