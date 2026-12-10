import type { Channel, ChannelDetail, ChannelLive, StatusStep } from "./channels";
import { agentsInOrder, clock, took } from "./tasks";
import type { AgentTrail, ReplyFile, StepKind, TaskStep } from "./tasks";

export type Look = "done" | "running" | "asking" | "failed" | "paused" | "next";

type Live = ChannelLive | undefined;

// WHY: the server can leave a worker record working after its session has exited, so a session that failed counts as stopped whatever its state says.
const exited = (live: Live) => live?.failed === true;

export type Standing = "done" | "failed" | ChannelLive["state"];

export const standingOf = ({ archived, live }: Channel): Standing => {
  if (archived) {
    return "done";
  }

  return exited(live) ? "failed" : (live?.state ?? "idle");
};

const plural = (count: number, one: string) => `${count} ${one}${count === 1 ? "" : "s"}`;

export const standingLine = (channel: Channel, now: Date) => {
  const standing = standingOf(channel);
  const { live } = channel;

  if (!live || standing === "done") {
    return [];
  }

  if (standing === "working") {
    return [
      took(now.getTime() - Date.parse(live.since)),
      ...(live.agents.working ? [plural(live.agents.working, "worker")] : []),
    ];
  }

  return [clock(new Date(standing === "needs" ? live.since : live.at), now)];
};

export const leadOf = ({ status, channel: { live } }: ChannelDetail) =>
  status ? { text: status.summary, at: status.at } : live && { text: live.line, at: live.at };

// WHY: a status is only what hex last wrote. Once its session is idle nothing is running, so a step it left in progress is drawn paused, beside when that status was written.
export const stepLook = (state: StatusStep["state"], live: Live): Look => {
  if (state === "done") {
    return "done";
  }

  if (state === "pending") {
    return "next";
  }

  if (state === "waiting") {
    return live?.state === "needs" && !exited(live) ? "asking" : "paused";
  }

  if (exited(live)) {
    return "failed";
  }

  return live && live.state !== "idle" ? "running" : "paused";
};

export const progressOf = ({ status, channel }: ChannelDetail) => {
  const steps = (status?.steps ?? []).map((step) => ({
    ...step,
    look: stepLook(step.state, channel.live),
  }));

  return {
    steps,
    bar: steps.map(({ look }) => (channel.archived ? "done" : look)),
    count: `${steps.filter((step) => step.state === "done").length} of ${steps.length}`,
  };
};

const WORKER_LOOKS = { done: "done", failed: "failed", stopped: "paused" } as const;

export const workerLook = ({ state }: AgentTrail, live: Live): Look => {
  if (state === "working") {
    return exited(live) ? "paused" : "running";
  }

  return WORKER_LOOKS[state];
};

export const modelName = (model: string) => {
  const { family, version } =
    /^claude-(?<family>[a-z]+)-(?<version>\d+(?:-\d{1,2})?)(?!\d)/u.exec(model)?.groups ?? {};

  return family === undefined || version === undefined
    ? model
    : `${family.slice(0, 1).toUpperCase()}${family.slice(1)} ${version.replace("-", ".")}`;
};

const workerTime = ({ state, since, end }: AgentTrail, now: Date) => {
  if (state === "working") {
    return since === undefined || since === "" ? "" : took(now.getTime() - Date.parse(since));
  }

  return end === undefined || end === "" ? "" : clock(new Date(end), now);
};

export const workersOf = ({ workers, channel: { live } }: ChannelDetail, now: Date) => {
  const rows = agentsInOrder(workers).shown.map((worker) => ({
    id: worker.id,
    name: worker.label,
    look: workerLook(worker, live),
    meta: [worker.model === undefined ? "" : modelName(worker.model), workerTime(worker, now)]
      .filter(Boolean)
      .join(" · "),
    note: (worker.state === "working" ? worker.line : (worker.result ?? worker.line)) ?? "",
  }));

  const working = rows.filter((row) => row.look === "running").length;

  return { rows, count: working ? `${working} working` : String(rows.length || "") };
};

export const updatesOf = ({ ask, steps }: ChannelDetail, now: Date) => [
  ...(ask ? [{ id: ask.id, yours: true, text: ask.question, note: "Needs input" }] : []),
  ...steps
    .filter((step) => step.kind === "say")
    .map((step) => ({
      id: step.id ?? step.at,
      yours: false,
      text: step.text,
      note: clock(new Date(step.at), now),
    })),
];

const FILE_KINDS: [RegExp, string][] = [
  [/^image\//u, "Image"],
  [/^video\//u, "Video"],
  [/^audio\//u, "Audio"],
  [/^text\/markdown/u, "Markdown"],
  [/^application\/pdf/u, "PDF"],
  [/^text\/plain/u, "Text"],
];

const UNITS = ["bytes", "KB", "MB", "GB"];

const sizeOf = (bytes: number) => {
  const unit = Math.min(
    UNITS.length - 1,
    Math.floor(Math.log(Math.max(1, bytes)) / Math.log(1024)),
  );

  const amount = bytes / 1024 ** unit;

  return `${amount < 10 && unit ? amount.toFixed(1) : Math.round(amount)} ${UNITS[unit]}`;
};

export const fileNote = ({ mimeType, name, size }: ReplyFile) => {
  const known = FILE_KINDS.find(([type]) => type.test(mimeType))?.[1];
  const extension = /\.(?<extension>[^.]+)$/u.exec(name)?.groups?.extension?.toUpperCase();

  return `${known ?? extension ?? "File"}, ${sizeOf(size)}`;
};

export const isPicture = ({ mimeType }: ReplyFile) => mimeType.startsWith("image/");

const TOOLS: Record<StepKind, string> = {
  run: "Run",
  read: "Read",
  edit: "Edit",
  search: "Find",
  web: "Web",
  agent: "Agent",
  plan: "Plan",
  tool: "Tool",
  think: "",
  say: "",
};

const RESULT_FITS = 12;

const resultOf = ({ state, result }: TaskStep, active: boolean) => {
  if (state === "running") {
    return active ? "running" : "";
  }

  const said = result?.trim() ?? "";

  if (said && said.length <= RESULT_FITS && !said.includes("\n")) {
    return said;
  }

  return state === "failed" ? "failed" : "";
};

export const activityOf = ({ steps, channel: { live } }: ChannelDetail, shown: number) => {
  const active = !!live && live.state !== "idle" && !exited(live);
  const acts = steps.filter((step) => TOOLS[step.kind] !== "");
  const failed = acts.filter((step) => step.state === "failed").length;

  return {
    count: [plural(acts.length, "step"), ...(failed ? [`${failed} failed`] : [])].join(" · "),
    rows: acts.slice(0, shown).map((step, i) => ({
      id: step.id ?? `${step.at} ${i}`,
      tool: TOOLS[step.kind],
      text: step.text,
      result: resultOf(step, active),
      failed: step.state === "failed",
    })),
    earlier: Math.max(0, acts.length - shown),
  };
};

export interface Span {
  text: string;
  look?: "strong" | "code";
}

// WHY: on the phone (Hermes) these marks matched with their named groups empty, so each is read off the text it matched.
const MARKED = /\*\*.+?\*\*|`[^`]+`|\*[^*\n]+\*|\[[^\]]+\]\([^)]*\)/gsu;

const spanOf = (marked: string): Span => {
  if (marked.startsWith("**")) {
    return { text: marked.slice(2, -2), look: "strong" };
  }

  if (marked.startsWith("`")) {
    return { text: marked.slice(1, -1), look: "code" };
  }

  return {
    text: marked.startsWith("*") ? marked.slice(1, -1) : marked.slice(1, marked.indexOf("](")),
  };
};

export const spansOf = (markdown: string): Span[] => {
  const spans: Span[] = [];
  let read = 0;

  for (const match of markdown.matchAll(MARKED)) {
    if (match.index > read) {
      spans.push({ text: markdown.slice(read, match.index) });
    }

    spans.push(spanOf(match[0]));
    read = match.index + match[0].length;
  }

  return read < markdown.length ? [...spans, { text: markdown.slice(read) }] : spans;
};

export const plain = (markdown: string) =>
  spansOf(markdown)
    .map((span) => span.text)
    .join("");
