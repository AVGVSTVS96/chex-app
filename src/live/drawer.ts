import { signOf } from "./channels";
import type { Channel, ChannelDetail, ChannelLive, StatusStep } from "./channels";
import { linkLabel } from "./sidebar";
import { workSign } from "./task-list";
import { agentsInOrder, clock, took } from "./tasks";
import type { AgentTrail, ChatTurn, ReplyFile, StepKind, TaskStep } from "./tasks";
import { AttachmentPath } from "./work";
import type { WorkDetail } from "./work";

export type Look = "done" | "running" | "asking" | "failed" | "paused" | "next";

export type DrawerDetail = WorkDetail | ChannelDetail;

type Live = ChannelLive | undefined;

const liveOf = (detail: DrawerDetail) => ("task" in detail ? detail.live : detail.channel.live);

// WHY: the server can leave a worker record working after its session has exited, so a session that failed counts as stopped whatever its state says.
const exited = (live: Live) => live?.failed === true;

const plural = (count: number, one: string) => `${count} ${one}${count === 1 ? "" : "s"}`;

export const standingLine = (channel: Channel, now: Date) => {
  const standing = signOf(channel);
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

export const leadOf = (detail: DrawerDetail) => {
  if ("task" in detail) {
    const { task } = detail;
    const text = task.description ?? task.line;

    if (task.status === "suggested") {
      return { text: task.description ?? "", at: task.createdAt };
    }

    return text !== null && text !== "" ? { text, at: task.updatedAt } : undefined;
  }

  const {
    status,
    channel: { live },
  } = detail;

  if (status) {
    return { text: status.summary, at: status.at };
  }

  // WHY: The live line is a shortened copy of the last reply, even during a new turn.
  if (!live || live.state !== "idle" || detail.steps.some((step) => step.kind === "say")) {
    return;
  }

  return { text: live.line, at: live.at };
};

// WHY: a status is only what chex last wrote. Once its session is idle nothing is running, so a step it left in progress is drawn paused, beside when that status was written.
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

export const progressOf = (detail: DrawerDetail) => {
  const live = liveOf(detail);
  const done = "task" in detail ? workSign(detail.task) === "done" : detail.channel.archived;

  const plan: StatusStep[] =
    "task" in detail
      ? detail.task.steps.map(({ status, title, note }) => ({
          title,
          note,
          state: status === "completed" ? "done" : status,
        }))
      : (detail.status?.steps ?? []);

  const steps = plan.map((step) => ({
    ...step,
    look: stepLook(step.state, live),
  }));

  return {
    steps,
    bar: steps.map(({ look }) => (done ? "done" : look)),
    count: `${steps.filter((step) => step.state === "done").length} of ${steps.length}`,
  };
};

export const repliesAfter = (turns: ChatTurn[], end: string | undefined) => {
  if (end === undefined) {
    return [];
  }

  const finished = Date.parse(end);

  return turns
    .filter(
      (turn) =>
        turn.at !== undefined &&
        Date.parse(turn.at) > finished &&
        turn.from === "chex" &&
        !turn.via &&
        turn.text.trim() !== "",
    )
    .reverse();
};

const WORKER_LOOKS = { done: "done", failed: "failed", stopped: "paused" } as const;

export const workerLook = ({ state }: AgentTrail, live: Live): Exclude<Look, "asking" | "next"> => {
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

export const workersOf = (detail: DrawerDetail, now: Date) => {
  const live = liveOf(detail);
  const { workers } = detail;

  const rows = agentsInOrder(workers).map((worker) => ({
    id: worker.id,
    name: worker.label,
    look: workerLook(worker, live),
    meta: [worker.model === undefined ? "" : modelName(worker.model), workerTime(worker, now)]
      .filter(Boolean)
      .join(" · "),
    note: (worker.state === "working" ? worker.line : (worker.result ?? worker.line)) ?? "",
    steps: worker.steps.filter((step) => step.kind !== "think"),
  }));

  const working = rows.filter((row) => row.look === "running").length;

  return { rows, count: working ? `${working} working` : String(rows.length || "") };
};

export const asksOf = (detail: DrawerDetail) =>
  "task" in detail ? detail.asks : [detail.ask].flatMap((ask) => ask ?? []);

export const updatesOf = (detail: DrawerDetail, now: Date) => {
  const lead = leadOf(detail)?.text;

  return "task" in detail
    ? [...detail.updates]
        .reverse()
        .filter(
          (entry) =>
            entry.kind !== "created" &&
            (entry.kind !== "note" || entry.text !== lead || entry.source !== null),
        )
        .map((entry) => ({
          id: `update:${entry.id}`,
          yours: entry.kind === "ask_answered",
          text: entry.text,
          note: [entry.source, clock(new Date(entry.at), now)].filter(Boolean).join(" · "),
        }))
    : detail.steps
        .filter((step) => step.kind === "say")
        .map((step) => ({
          id: step.id ?? step.at,
          yours: false,
          text: step.text,
          note: clock(new Date(step.at), now),
        }));
};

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

export type Resource = WorkDetail["resources"][number] | ReplyFile;

export type Preview =
  | { upload: string; picture: boolean }
  | { attachment: AttachmentPath; picture: boolean };

type Destination = Preview | { url: string };

const destination = (file: Resource): Destination | undefined => {
  if ("mimeType" in file) {
    return { upload: file.id, picture: isPicture(file) };
  }

  const picture = file.kind?.startsWith("image/") === true;

  if (file.source === "upload" && file.url.startsWith("/uploads/")) {
    return { upload: file.url.slice("/uploads/".length), picture };
  }

  if (file.source === "attachment") {
    const attachment = AttachmentPath.safeParse(file.url).data;

    return attachment ? { attachment, picture } : undefined;
  }

  if (file.source === "link" && linkLabel(file.url) !== undefined) {
    return { url: file.url };
  }

  return undefined;
};

export const resourceOf = (file: Resource) => {
  const target = destination(file);

  return {
    target,
    name: "name" in file ? file.name : file.title,
    note:
      "name" in file
        ? fileNote(file)
        : (file.subtitle ??
          (target ? (linkLabel(file.url) ?? file.kind ?? file.title) : "Preview unavailable")),
  };
};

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
  say: "Report",
};

const PREVIEW_FITS = 12;

const previewOf = ({ state, result }: TaskStep, active: boolean) => {
  if (state === "running") {
    return active ? "running" : "";
  }

  const said = result?.trim() ?? "";

  if (said && said.length <= PREVIEW_FITS && !said.includes("\n")) {
    return said;
  }

  return state === "failed" ? "failed" : "";
};

export const activityRow = (step: TaskStep, i: number, active: boolean) => ({
  ...step,
  id: step.id ?? `${step.at} ${i}`,
  tool: TOOLS[step.kind],
  preview: previewOf(step, active),
  failed: step.state === "failed",
});

export const activityOf = (detail: DrawerDetail, shown: number) => {
  const live = liveOf(detail);
  const steps = "task" in detail ? detail.activity : detail.steps;
  const active = !!live && live.state !== "idle" && !exited(live);

  return operationsOf(steps, active, shown);
};

export const operationsOf = (steps: TaskStep[], active: boolean, shown: number) => {
  const acts = steps.filter(
    (step) => step.kind !== "think" && step.kind !== "say" && step.kind !== "agent",
  );

  const failed = acts.filter((step) => step.state === "failed").length;

  return {
    count: [plural(acts.length, "step"), ...(failed ? [`${failed} failed`] : [])].join(" · "),
    rows: acts.slice(0, shown).map((step, i) => activityRow(step, i, active)),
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
