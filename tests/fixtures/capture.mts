import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

import * as z from "zod";

const Json = z.json();

type Json = z.infer<typeof Json>;

const Item = z.record(z.string(), Json);

type Item = z.infer<typeof Item>;

const Items = z.array(Item);
const List = z.array(Json);
const Scalar = z.union([z.string(), z.number(), z.boolean(), z.null()]).optional();

const chex = z.string().default("http://127.0.0.1:8790").parse(process.env.CHEX_URL);
const token = z.string().optional().parse(process.env.EXPO_PUBLIC_CHEX_TOKEN);
const records = path.join(homedir(), ".claude/channels/voice/calls");
const out = import.meta.dirname;

const readWithoutStartingACheck = async (route: string) => {
  const response = await fetch(`${chex}${route}${route.includes("?") ? "&" : "?"}after=1`, {
    headers: { Authorization: `Bearer ${String(token)}` },
    signal: AbortSignal.timeout(900_000),
  });

  if (!response.ok) {
    throw new Error(`${route}: HTTP ${response.status}`);
  }

  return Item.parse(await response.json());
};

const text = (value: Json | undefined) => String(Scalar.parse(value));

const firstOfEachKindThenUpTo = (
  items: Json | undefined,
  kind: (item: Item) => string,
  most: number,
) => {
  const list = Items.parse(items);
  const firsts = list.filter((item, i) => list.findIndex((one) => kind(one) === kind(item)) === i);

  return [...firsts, ...list.filter((item) => !firsts.includes(item))].slice(
    0,
    Math.max(most, firsts.length),
  );
};

const field = (key: string) => (item: Item) => text(item[key]);

const BRANCHED_ON = new Set([
  "kind",
  "state",
  "from",
  "end",
  "who",
  "app",
  "via",
  "mark",
  "tag",
  "voice",
]);

const IDS = new Set(["id", "task", "call", "live", "agent", "claude", "thread", "key", "ask"]);
const TIME = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/u;
const standIns = new Map<string, string>();

const fake = (value: string, as: (n: number) => string) => {
  const known = standIns.get(value);

  if (known !== undefined) {
    return known;
  }

  const made = as(standIns.size + 1);
  standIns.set(value, made);

  return made;
};

const scrub = (value: Json, key = ""): Json => {
  if (Array.isArray(value)) {
    return value.map((one) => scrub(one, key));
  }

  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, scrub(v, k)]));
  }

  if (key === "dollars") {
    return 0;
  }

  if (typeof value !== "string" || BRANCHED_ON.has(key) || TIME.test(value)) {
    return value;
  }

  if (IDS.has(key)) {
    return fake(value, (n) => `${key}-${n}`);
  }

  if (key === "link" || key === "url") {
    return fake(value, (n) => `https://example.com/${n}`);
  }

  return key || "text";
};

const write = (name: string, value: Json) => {
  writeFileSync(path.join(out, `${name}.json`), `${JSON.stringify(scrub(value), null, 2)}\n`);
};

const calls = await readWithoutStartingACheck("/calls");

write("calls", {
  ...calls,
  calls: firstOfEachKindThenUpTo(calls.calls, (call) => `${text(call.from)} ${text(call.end)}`, 8),
});

const record = (name: string) =>
  Item.parse(JSON.parse(readFileSync(path.join(records, `${name}.json`), "utf-8")));

const kinds = (call: Item) => new Set(Items.parse(call.moments ?? []).map(field("kind"))).size;

const all = readdirSync(records)
  .filter((name) => name.startsWith("live_"))
  .map((name) => record(name.slice(0, -5)));

const [fullest] = all.toSorted((a, b) => kinds(b) - kinds(a));

if (fullest === undefined) {
  throw new Error(`${records} has no live_ call records`);
}

write("call", {
  ...fullest,
  turns: List.parse(fullest.turns).slice(0, 4),
  tasks: firstOfEachKindThenUpTo(fullest.tasks, field("state"), 4),
  moments: firstOfEachKindThenUpTo(
    all.flatMap((call) => List.parse(call.moments ?? [])),
    field("kind"),
    0,
  ),
});

const directory = await readWithoutStartingACheck("/channels");
const general = Items.parse(directory.channels).find((channel) => channel.kind === "general");

if (general) {
  const chat = await readWithoutStartingACheck(
    `/channels/${encodeURIComponent(text(general.id))}/chat`,
  );

  write("chat", {
    version: chat.version ?? 0,
    sends: chat.sends ?? true,
    total: chat.total ?? 0,
    turns: Items.parse(chat.turns)
      .slice(0, 8)
      .map(({ text: message, from, at }) => ({
        text: message ?? "",
        from: from ?? "chex",
        at: at ?? "",
      })),
    waiting: [],
  });
}
