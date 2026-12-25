import { timeOfDay } from "./calls";
import { signOf } from "./channels";
import type { Channel, ChannelDetail, ChannelLive } from "./channels";
import { linkLabel } from "./sidebar";
import { workSign } from "./task-list";
import { agentsInOrder, clock, startOfDay, took } from "./tasks";
import type { AgentTrail, ChatTurn, ReplyFile, StepKind, TaskStep } from "./tasks";
import { AttachmentPath } from "./work";
import type { Work, WorkDetail } from "./work";

export type Look = "done" | "running" | "asking" | "failed" | "paused" | "next";

export type DrawerDetail = WorkDetail | ChannelDetail;

type Live = ChannelLive | undefined;

type PlanStep = Work["steps"][number];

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
  if ("channel" in detail) {
    return;
  }

  const { task } = detail;

  if (task.status === "suggested") {
    return { text: task.description ?? "", at: task.createdAt };
  }

  const text = task.description ?? task.line;

  const at = [task.updatedAt, detail.live?.at ?? ""].sort().at(-1) ?? task.updatedAt;

  return text !== null && text !== "" ? { text, at } : undefined;
};

// WHY: once a session is idle nothing is running, so a step it left in progress is drawn paused.
export const stepLook = (status: PlanStep["status"], live: Live): Look => {
  if (status === "completed") {
    return "done";
  }

  if (status === "pending") {
    return "next";
  }

  if (status === "waiting") {
    return live?.state === "needs" && !exited(live) ? "asking" : "paused";
  }

  if (exited(live)) {
    return "failed";
  }

  return live && live.state !== "idle" ? "running" : "paused";
};

export const progressOf = (detail: DrawerDetail) => {
  const plan = "task" in detail ? detail.task.steps : [];
  const done = "task" in detail && workSign(detail.task) === "done";
  const steps = plan.map((step) => ({ ...step, look: stepLook(step.status, liveOf(detail)) }));

  return {
    steps,
    bar: steps.map(({ look }) => (done ? "done" : look)),
    count: `${steps.filter((step) => step.status === "completed").length} of ${steps.length}`,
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

const stepsOf = (detail: DrawerDetail) => ("task" in detail ? detail.activity : detail.steps);

export const whenOf = (at: string, now: Date) => {
  const when = new Date(at);

  return when.getTime() >= startOfDay(now)
    ? timeOfDay(at)
    : `${clock(when, now)}, ${timeOfDay(at)}`;
};

// WHY: a status change with nothing to say repeats the header.
const STATUS_WORDS = new Set(["Created", "Started", "Ready", "Completed", "Reopened", "Dismissed"]);

interface Moment {
  id: string;
  at: string;
  text: string;
  yours: boolean;
  source: string | null;
  steps: TaskStep[];
}

// WHY: an agent says what it's about to do and then does it, so each step belongs to the last thing it said.
const momentsOf = (steps: TaskStep[]) => {
  const moments: Moment[] = [];
  let current: Moment | undefined;

  for (const step of steps.toReversed()) {
    const { id, at, kind } = step;

    if (kind === "say") {
      current = undefined;
    } else if (kind === "think" || !current) {
      const text = kind === "think" ? step.text : "";
      current = { id: `step:${id ?? at}`, at, text, yours: false, source: null, steps: [] };
      moments.push(current);
    }

    if (current && isOperation(step)) {
      current.steps.unshift(step);
    }
  }

  return moments.filter(({ text, steps: done }) => text !== "" || done.length > 0);
};

export const timelineOf = (detail: DrawerDetail, now: Date) => {
  const live = liveOf(detail);
  const active = !!live && live.state !== "idle" && !exited(live);
  const worked = momentsOf(stepsOf(detail));
  const latest = worked.at(-1);

  const saved = ("task" in detail ? detail.updates : [])
    .filter((entry) => !STATUS_WORDS.has(entry.text))
    .map(({ id, at, text, kind, source }): Moment => {
      const yours = kind === "ask_answered";

      return { id: `update:${id}`, at, text, yours, source, steps: [] };
    });

  const { count } = operationsOf(stepsOf(detail), active, 0);

  const rows = [...worked, ...saved]
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .map((moment) => {
      const work = operationsOf(moment.steps, active && moment === latest, Infinity);

      return {
        ...moment,
        ...work,
        current: active && moment === latest,
        note: [moment.source, whenOf(moment.at, now), moment.steps.length ? work.count : ""]
          .filter(Boolean)
          .join(" · "),
      };
    });

  return { count, rows };
};

export type TimelineRow = ReturnType<typeof timelineOf>["rows"][number];

// WHY: while a task runs, its last reply answers an earlier message.
export const answerOf = (detail: DrawerDetail, turns: ChatTurn[]) =>
  "task" in detail && ["idle", "done"].includes(workSign(detail.task))
    ? turns.findLast(
        ({ from, via, ask, text }) => from === "chex" && !via && !ask && text.trim() !== "",
      )
    : undefined;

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

const isOperation = ({ kind }: TaskStep) => kind !== "think" && kind !== "say" && kind !== "agent";

export const operationsOf = (steps: TaskStep[], active: boolean, shown: number) => {
  const acts = steps.filter(isOperation);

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
