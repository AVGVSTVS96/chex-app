import type { Chat, ChatTurn, Task, TaskStep } from "./tasks";
import { startOfDay } from "./tasks";

export type Entry =
  | { kind: "day"; key: string; at: string }
  | { kind: "said"; key: string; turn: ChatTurn }
  | { kind: "work"; key: string; steps: TaskStep[]; live: boolean };

type Said = Extract<Entry, { kind: "said" }>;

type Work = Extract<Entry, { kind: "work" }>;

const time = (at: string | undefined) => (at === undefined || at === "" ? 0 : Date.parse(at));

const messagesOf = (task: Task, chat: Chat | undefined): Said[] => {
  const turns = chat?.turns ?? [];
  const first = (chat?.total ?? 0) - turns.length;
  const calls = task.app === "voice";

  const typed = turns.flatMap((turn, i): Said[] =>
    calls && turn.from === "hex" ? [] : [{ kind: "said", key: `turn ${first + i}`, turn }],
  );

  const spoken = task.steps.flatMap((step): Said[] =>
    calls && step.kind === "say"
      ? [
          {
            kind: "said",
            key: `said ${step.id ?? step.at}`,
            turn: { from: "hex", text: step.text, at: step.at },
          },
        ]
      : [],
  );

  return [...typed, ...spoken];
};

const works = (steps: TaskStep[]) => steps.some((step) => step.kind !== "think");

export const threadOf = (task: Task, chat: Chat | undefined): Entry[] => {
  const messages = messagesOf(task, chat).map((said) => ({ at: time(said.turn.at), said }));

  const steps = task.steps
    .filter((step) => step.kind !== "say")
    .map((step) => ({ at: time(step.at), step }));

  const timeline = [...messages, ...steps]
    .map((one, i) => ({ ...one, i }))
    .sort((a, b) => a.at - b.at || a.i - b.i);

  const entries: Entry[] = [];
  let pending: TaskStep[] = [];
  let day: number | undefined;

  const flush = (live: boolean) => {
    const [first] = pending;

    if (first && (live || works(pending))) {
      entries.push({ kind: "work", key: `work ${first.id ?? first.at}`, steps: pending, live });
    }

    pending = [];
  };

  for (const one of timeline) {
    if ("step" in one) {
      pending.push(one.step);
    } else {
      flush(false);

      const today = one.at === 0 ? day : startOfDay(new Date(one.at));

      if (day !== undefined && today !== undefined && today !== day) {
        entries.push({ kind: "day", key: `day ${today}`, at: new Date(one.at).toISOString() });
      }

      day = today;
      entries.push(one.said);
    }
  }

  flush(task.running);

  return entries;
};

export const agentsIn = (work: Work) =>
  work.steps.flatMap((step) => (step.kind === "agent" && step.id !== undefined ? [step.id] : []));

export const workSpan = ({ steps }: Work, now = new Date()) => {
  const first = steps[0];
  const last = steps.at(-1);

  if (!first || !last) {
    return 0;
  }

  const end = last.state === "running" ? now.getTime() : time(last.end ?? last.at);

  return Math.max(0, end - time(first.at));
};

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

export const workWords = (work: Work, took: string) => {
  const agents = agentsIn(work).length;
  const steps = work.steps.filter((step) => step.kind !== "think" && step.kind !== "agent").length;

  return [
    [work.live ? "Working" : "Worked", took].filter(Boolean).join(" "),
    steps ? count(steps, "step") : "",
    agents ? count(agents, "agent") : "",
  ]
    .filter(Boolean)
    .join(" · ");
};

export const doingIn = ({ steps }: Work) => {
  const last = steps.findLast((step) => step.kind !== "agent") ?? steps.at(-1);

  return (last?.text ?? "").trim().split("\n")[0] ?? "";
};

export const dayLabel = (at: string, now = new Date()) => {
  const day = startOfDay(new Date(at));
  const today = startOfDay(now);

  if (day === today) {
    return "Today";
  }

  if (day === startOfDay(new Date(today - 1))) {
    return "Yesterday";
  }

  return new Date(at).toLocaleDateString([], { month: "short", day: "numeric" });
};

export const listed = <Row extends { app: string; line: string; agents: unknown[]; state: string }>(
  rows: Row[],
) =>
  rows.filter(
    (row) =>
      row.app !== "voice" || row.line !== "" || row.agents.length > 0 || row.state !== "idle",
  );
